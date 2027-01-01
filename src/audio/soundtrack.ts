import { MUSIC_CUES, type MusicState } from '../config/music';
import { MUSIC, MUSIC_PAD, type MusicId } from '../config/musicBank';

/** One recording sounding, and the fader it sounds through. */
interface Deck { state: MusicState; key: string; gain: GainNode; stop: (after: number) => void; from: number; began: number; length: number; media?: HTMLAudioElement }
interface Loaded { buffer: AudioBuffer; seconds: number; used: number }
/** A file of the person's own: played straight from the file, so nothing of its size is ever decoded into memory. */
export type Reference = { url: string } | { blob: Blob };

/**
 * Plays one piece of music at a time. Files are fetched when they are likely to be wanted, decoded music is kept within a budget,
 * and whatever was playing goes on until its successor is ready. If a file cannot be had, `onMissing` lets something else play.
 */
export class Soundtrack {
  private deck: Deck | null = null; private leaving = new Set<Deck>(); private bytes = new Map<string, Promise<ArrayBuffer | null>>(); private ready = new Map<string, Loaded>(); private opening = new Map<string, Promise<AudioBuffer | null>>();
  private left = new Map<string, { at: number; when: number }>(); private want: MusicState = 'silent'; private ask = 0; private tone: BiquadFilterNode; private links = new Map<string, string>(); private dark = 0;
  references = new Map<string, Reference>(); useReferences = false;
  constructor(private ctx: BaseAudioContext, out: AudioNode, private keep: number, private onMissing: (state: MusicState | null) => void = () => undefined) { this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 20000; this.tone.Q.value = 0.2; this.tone.connect(out); }

  get playing() { return this.deck ? { state: this.deck.state, key: this.deck.key } : null; }
  /** How many recordings can be heard right now: one, or two while one gives way to the other. */
  get sounding() { return (this.deck ? 1 : 0) + this.leaving.size; }
  get held() { return [...this.ready.values()].reduce((n, l) => n + l.seconds, 0); }

  private ref(s: MusicState) { const r = MUSIC_CUES[s].reference; return this.useReferences && r ? this.references.get(r) : undefined; }
  private key(s: MusicState): string | null { const c = MUSIC_CUES[s]; return this.ref(s) ? `ref:${c.reference}` : c.own; }

  /** Changes the music. Asking for what is already playing does nothing. */
  async to(state: MusicState) {
    if (state === this.want) return; this.want = state; const ask = ++this.ask, cue = MUSIC_CUES[state], key = this.key(state);
    // The same recording under another name only changes level.
    if (this.deck && key === this.deck.key && cue.resume > 0) { this.deck.state = state; this.deck.gain.gain.setTargetAtTime(cue.level, this.ctx.currentTime, 0.5); return; }
    if (!key) { this.release(cue.fade[1]); this.onMissing(null); this.warm(state); return; }
    if (key.startsWith('ref:')) { if (await this.media(state, key, ask)) return; if (ask !== this.ask) return; }
    const own = cue.own!, buffer = await this.load(own); if (ask !== this.ask) return;
    if (!buffer) { this.release(cue.fade[1]); this.onMissing(state); return; }
    this.onMissing(null); this.release(cue.fade[1]); const at = this.start(own, cue.resume), g = this.fader(cue.level, cue.fade[0]), src = this.ctx.createBufferSource(), [len, loops] = MUSIC[own]; src.buffer = buffer;
    if (loops) { src.loop = true; src.loopStart = MUSIC_PAD; src.loopEnd = MUSIC_PAD + len; } src.connect(g); src.start(0, (loops ? MUSIC_PAD : 0) + at);
    const d: Deck = { state, key: own, gain: g, from: at, began: this.ctx.currentTime, length: len, stop: (t) => { src.stop(this.ctx.currentTime + t); } }; this.deck = d;
    src.onended = () => { src.disconnect(); g.disconnect(); this.leaving.delete(d); if (this.deck === d) this.deck = null; }; this.warm(state);
  }
  private start(key: string, resume: number) { const l = this.left.get(key); return l && resume && performance.now() / 1000 - l.when < resume ? l.at : 0; }
  private fader(level: number, seconds: number) { const g = this.ctx.createGain(), t = this.ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.setValueCurveAtTime(curve(0, level), t, Math.max(0.02, seconds)); g.connect(this.tone); return g; }
  /** The one that was playing leaves, and where it was is remembered. Anything still on its way out from before goes at once: two at a time is the most there ever is. */
  private release(seconds: number) {
    for (const d of this.leaving) { fade(d.gain, this.ctx.currentTime, 0.06); d.stop(0.08); } const d = this.deck; if (!d) return; this.deck = null; this.leaving.add(d);
    this.left.set(d.key, { at: d.media ? d.media.currentTime : (d.from + this.ctx.currentTime - d.began) % d.length, when: performance.now() / 1000 }); fade(d.gain, this.ctx.currentTime, seconds); d.stop(seconds + 0.05);
  }
  /** One of the person's own files, streamed. Some pages may not play from a local address, and then it is not used. */
  private async media(state: MusicState, key: string, ask: number): Promise<boolean> {
    const r = this.ref(state), c = this.ctx as AudioContext; if (!r || typeof Audio === 'undefined' || !c.createMediaElementSource) return false; const el = new Audio(); let url = 'url' in r ? r.url : this.links.get(key); if (!url) { url = URL.createObjectURL((r as { blob: Blob }).blob); this.links.set(key, url); }
    el.src = url; el.loop = true; el.preload = 'auto'; const cue = MUSIC_CUES[state]; try { await el.play(); } catch { el.removeAttribute('src'); return false; } if (ask !== this.ask) { el.pause(); el.removeAttribute('src'); return true; }
    const at = this.start(key, cue.resume); if (at) el.currentTime = at; this.onMissing(null); this.release(cue.fade[1]); const g = this.fader(cue.level * 0.8, cue.fade[0]), src = c.createMediaElementSource(el); src.connect(g);
    const d: Deck = { state, key, gain: g, from: at, began: c.currentTime, length: 1e9, media: el, stop: (t) => { setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); src.disconnect(); g.disconnect(); this.leaving.delete(d); }, t * 1000); } }; this.deck = d; return true;
  }

  private fetch(id: MusicId) { let p = this.bytes.get(id); if (!p) { p = fetch(`audio/music/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null).then((b) => { if (!b) this.bytes.delete(id); return b; }); this.bytes.set(id, p); } return p; }
  private load(id: MusicId): Promise<AudioBuffer | null> {
    const l = this.ready.get(id); if (l) { l.used = performance.now(); return Promise.resolve(l.buffer); }
    let p = this.opening.get(id); if (!p) { p = this.fetch(id).then((b) => (b ? this.ctx.decodeAudioData(b.slice(0)) : null)).catch(() => null).then((buffer) => { this.opening.delete(id); if (buffer) { this.ready.set(id, { buffer, seconds: buffer.duration, used: performance.now() }); this.trim(id); } return buffer; }); this.opening.set(id, p); }
    return p;
  }
  /** Lets go of the decoded music that has gone unused longest, until the rest fits. What is being played is never let go. */
  private trim(fresh: string) { const inUse = new Set([fresh, this.deck?.key, MUSIC_CUES[this.want].own]); for (const [k] of [...this.ready].sort((a, b) => a[1].used - b[1].used)) { if (this.held <= this.keep) return; if (!inUse.has(k)) this.ready.delete(k); } }
  /** Has what is likely to come next ready, one file at a time, as far as the budget goes. */
  private async warm(state: MusicState) { const ask = this.ask; for (const s of MUSIC_CUES[state].next ?? []) { const id = MUSIC_CUES[s].own; if (!id || this.ready.has(id)) continue; if (this.held + MUSIC[id][0] <= this.keep) await this.load(id); else await this.fetch(id); if (ask !== this.ask) return; } }
  /** 0 is held back and dark, 1 is everything: how hard the fight is going. */
  drive(k: number) { const f = 1100 * (20000 / 1100) ** (0.72 + 0.28 * Math.max(0, Math.min(1, k))); if (Math.abs(f - this.dark) < 60) return; this.dark = f; this.tone.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.8); }
  /** Forgets where everything was, so a fight begun again begins with its first bar. */
  forget() { this.left.clear(); }
  /** Whether references are used has changed, or which there are: what is playing is looked up again. */
  refresh() { const w = this.want; this.want = 'silent'; if (w === 'silent') return; if (this.deck && this.deck.key === this.key(w)) { this.want = w; return; } void this.to(w); }
  /** Lets go of everything but what is playing. */
  clean() { for (const k of [...this.ready.keys()]) if (k !== this.deck?.key) this.ready.delete(k); }
}
/** Equal power: two pieces passing each other never dip or swell. */
const curve = (a: number, b: number) => Float32Array.from({ length: 33 }, (_, i) => a + (b - a) * (b > a ? Math.sin((i / 32) * Math.PI / 2) : 1 - Math.cos((i / 32) * Math.PI / 2)));
function fade(g: GainNode, t: number, seconds: number) { const now = g.gain.value; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(now, t); g.gain.setValueCurveAtTime(curve(now, 0), t + 0.001, Math.max(0.02, seconds)); }
