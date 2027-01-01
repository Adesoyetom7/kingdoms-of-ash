import { BEND_LOOK } from '../config/impact';
import { type Bus, MUSIC_RULES, REFERENCES, type MusicState } from '../config/music';
import { SCORES, type Score, type ScoreId } from '../config/score';
import { SOUND_LOOPS, SOUND_MARK, SOUNDS, type SoundId } from '../config/soundBank';
import { VOICE_FILES } from '../config/voiceFiles';
import { Mixer } from './mixer';
import { Soundtrack } from './soundtrack';

interface Play { gain?: number; /** Playback speed: below 1 is deeper and slower. */ rate?: number; /** How much pitch may wander, up or down. */ vary?: number; /** Share sent to the room. */ wet?: number; delay?: number; out?: AudioNode; at?: number; lowpass?: number }
export type Ground = 'earth' | 'stone' | 'grass' | 'wood';
/** Where Ade stands, as far as the country around him can be heard. */
export interface Air { /** Free to be heard: he is walking, not fighting or reading. */ open: boolean; holy: boolean; /** The palace, the gates and the villages: walls that are still coming down. */ ruins: boolean }
/** Played by the composer inside the game when a music file cannot be had. */
const STAND_IN: Partial<Record<MusicState, ScoreId>> = { menu: 'title', opening: 'before', explore: 'explore', danger: 'wary', combat: 'fight', boss: 'boss', bossRage: 'last', wrath: 'last', victory: 'vow', defeat: 'waking', emotional: 'waking', ancestors: 'vow', heroic: 'vow' };
const letters = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The one place sound goes through. The desk (mixer.ts) holds the faders, the music player (soundtrack.ts) one piece at a time,
 * and this class the rest: cues, the country around him, and spoken lines. What the music should be is decided in director.ts.
 *
 * Every sound is a recording (see docs/AUDIO.md), cut and layered into one file by art/audio/bake.py. Each cue has several takes;
 * the same take never plays twice running, and pitch and level wander a little every time.
 */
export class GameAudio {
  private ctx: AudioContext | null = null; private bank: AudioBuffer | null = null; private shift = 0; private file: Promise<ArrayBuffer | null> | null = null;
  private desk: Mixer | null = null; track: Soundtrack | null = null; private levels: Partial<Record<Bus, number>> = {}; private muted = false; private asked: MusicState = 'silent'; private wantRefs = false; private refs = new Map<string, Blob>(); private folder: Set<string> | null = null;
  private fx!: GainNode; private wet!: GainNode; private music!: GainNode; private world!: GainNode; private airs!: GainNode; private veils: BiquadFilterNode[] = []; private bends: GainNode[] = []; private fire!: GainNode; private rain!: GainNode; private hold!: GainNode; private speech!: GainNode; private out: AudioNode | null = null; private bent = 0;
  private intensity = 0; private want = 0; private boss = false; private next = 0; private beat = 0; private paused = false; private fireLevel = 0;
  private score: ScoreId = 'silent'; private chordAt = 0; private step12 = 0; private air = 9; private pop = 1; private lines = new Map<string, Promise<AudioBuffer | null>>(); private said = new Map<string, AudioBuffer>(); private own = new Map<string, Blob>(); private speaking: { s: AudioBufferSourceNode; g: GainNode } | null = null; private word = 0;
  private last = new Map<SoundId, number>(); private recent = new Map<SoundId, number>();

  /** Fetches the recordings early, so nothing waits on them when the fighting starts. */
  preload() { this.file ??= fetch('audio/sounds.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); return this.file; }
  /** Browsers allow sound only after a click or a key. This waits for the first, and again whenever the browser takes sound away. */
  listen(onSound: () => void) {
    const f = () => { if (this.ctx?.state !== 'running') { const first = !this.ctx; this.start(); if (first) onSound(); } };
    for (const e of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(e, f, { passive: true, capture: true });
    // Every menu answers the same way: a tap on the rim to pass over a button, the skin of the drum to choose one.
    let over: EventTarget | null = null; const button = (e: Event) => (e.target as Element | null)?.closest?.('button:not(:disabled)') ?? null;
    for (const e of ['pointerover', 'focusin'] as const) document.addEventListener(e, (x) => { const b = button(x); if (b && b !== over) this.uiMove(); over = b; }, { passive: true });
    document.addEventListener('click', (x) => { const b = button(x); if (b && !b.classList.contains('main')) this.ui(); }, { passive: true });
    // Without this an iPhone with its ring switch off plays nothing.
    try { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback'; } catch { /* fine */ }
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); });
  }

  start() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, desk = (this.desk = new Mixer(c, this.levels)); desk.mute(this.muted);
    // The world's own sounds pass through a filter that closes while a perfect dodge bends time. Ade's do not.
    const veil = (to: AudioNode) => { const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.3; g.connect(f).connect(to); this.veils.push(f); this.bends.push(g); return g; };
    this.fx = c.createGain(); this.fx.connect(desk.bus.sfx); this.world = veil(desk.bus.sfx); this.airs = veil(desk.bus.ambience); this.music = veil(desk.bus.music);
    // Open ground between ruins: one early slap from the walls, then a short dark tail.
    const len = Math.round(c.sampleRate * 1.5), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); let soft = 0; for (let i = 0; i < len; i++) { const u = i / len, k = 0.55 - 0.42 * u; soft += ((Math.random() * 2 - 1) - soft) * k; x[i] = soft * (1 - u) ** 4 * (i < c.sampleRate * 0.012 ? 0 : 1); } }
    const rev = c.createConvolver(); rev.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.5; this.wet.connect(rev).connect(desk.bus.sfx);
    const quiet = (to: AudioNode) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    this.fire = quiet(this.airs); this.rain = quiet(this.airs); this.hold = quiet(this.music); this.speech = c.createGain(); this.speech.gain.value = 1.15; this.speech.connect(desk.bus.narration);
    const small = window.matchMedia?.('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
    this.track = new Soundtrack(c, this.music, small ? MUSIC_RULES.keep.small : MUSIC_RULES.keep.desk, (s) => this.standIn(s)); this.link();
    this.next = c.currentTime + 0.2; if (this.asked !== 'silent') void this.track.to(this.asked);
    void this.preload().then((d) => d && c.decodeAudioData(d.slice(0))).then((b) => { if (b) this.ready(b); }).catch((e) => console.warn('Sound could not be read', e));
  }
  private ready(b: AudioBuffer) {
    // Decoders differ in how much silence they leave at the front. A click at a known place shows by how much.
    const d = b.getChannelData(0), until = Math.min(d.length, Math.round(b.sampleRate * 0.19)); let top = 0, at = 0; for (let i = 0; i < until; i++) if (Math.abs(d[i]) > top) { top = Math.abs(d[i]); at = i; }
    this.shift = top > 0.05 ? at / b.sampleRate - SOUND_MARK : 0; this.bank = b;
    for (const [k, to] of [['wind', this.airs], ['fire', this.fire], ['rain', this.rain], ['hold', this.hold]] as const) { const s = this.ctx!.createBufferSource(), [a, n] = SOUND_LOOPS[k]; s.buffer = b; s.loop = true; s.loopStart = a + this.shift; s.loopEnd = a + n + this.shift; const g = this.ctx!.createGain(); g.gain.value = k === 'wind' ? 0.5 : 1; s.connect(g).connect(to); s.start(0, a + this.shift); }
  }

  // ---- The desk ----
  setLevel(b: Bus, v: number) { this.levels[b] = v; this.desk?.set(b, v); }
  setMuted(on: boolean) { this.muted = on; this.desk?.mute(on); }
  setPaused(p: boolean) { if (p === this.paused) return; this.paused = p; this.desk?.duck('pause', p ? { music: MUSIC_RULES.duck.paused, sfx: 0.5, ambience: 0.25 } : null); }
  /** Words that matter are being said, with a voice or without. */
  setDialogue(on: boolean) { if (on || this.desk) this.desk?.duck('words', on ? { music: MUSIC_RULES.duck.dialogue, ambience: 0.75 } : null, 0.35); }

  // ---- Music ----
  /** What the music should be now. Saying the same thing again changes nothing. */
  setMusic(s: MusicState) { this.asked = s; void this.track?.to(s); }
  /** Forgets where each piece was: a life begun again, or another level. */
  freshMusic() { this.track?.forget(); this.track?.clean(); }
  drive(k: number) { this.track?.drive(k); }
  private standIn(s: MusicState | null) { const id = (s && STAND_IN[s]) ?? 'silent'; if (id === this.score) return; this.score = id; this.step12 = 0; if (this.ctx) this.chordAt = Math.min(this.chordAt, this.ctx.currentTime + 0.4); }

  // ---- The person's own files ----
  /** Takes files the person picked: music known by title, or spoken lines known by key, such as opening1.mp3. They stay in this page and are gone when it closes. */
  takeFiles(files: Iterable<File>) {
    let music = 0, voice = 0; for (const f of files) { const n = letters(f.name.replace(/\.[^.]+$/, '')), ref = Object.entries(REFERENCES).find(([id, t]) => n.includes(letters(id)) || n.includes(letters(t)));
      if (ref) { this.refs.set(ref[0], f); music++; } else { const k = /([a-z]+\d+)$/i.exec(f.name.replace(/\.[^.]+$/, ''))?.[1]; if (k) { this.own.set(k.toLowerCase(), f); this.lines.delete(k); this.said.delete(k); voice++; } } }
    this.link(); this.track?.refresh(); return { music, voice };
  }
  setReferences(on: boolean) { if (on === this.wantRefs) return; this.wantRefs = on; this.link(); this.track?.refresh(); }
  /** On the person's own computer, `npm run dev` also serves the folder reference-audio. It does not exist anywhere else. */
  async findReferences() { if (import.meta.env.DEV) try { const r = await fetch('/reference-audio/list.json'); if (r.ok) this.folder = new Set(await r.json() as string[]); } catch { /* there is none */ } this.link(); this.track?.refresh(); return this.references; }
  get references() { return new Set([...this.refs.keys(), ...(this.folder ?? [])]).size; }
  private link() { const t = this.track; if (!t) return; t.useReferences = this.wantRefs; t.references.clear(); for (const id of this.folder ?? []) t.references.set(id, { url: `/reference-audio/${id}.mp3` }); for (const [id, blob] of this.refs) t.references.set(id, { blob }); }

  // ---- Spoken lines ----
  has(key: string) { return VOICE_FILES.includes(key) || this.own.has(key.toLowerCase()); }
  /** Lets every spoken line of a scene be ready before it is needed. */
  learn(keys: readonly string[]) {
    return Promise.all(keys.filter((k) => this.has(k)).map((k) => { let p = this.lines.get(k); if (!p) { const mine = this.own.get(k.toLowerCase()); p = (mine ? mine.arrayBuffer() : fetch(`audio/voice/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null))).then((d) => (d && this.ctx ? this.ctx.decodeAudioData(d) : null)).catch(() => null).then((b) => { if (b) this.said.set(k, b); else this.lines.delete(k); return b; }); this.lines.set(k, p); } return p; }));
  }
  /** Speaks a line that is ready, now, and says how many seconds it lasts. 0 when there is no recording of it. */
  say(key: string, far: boolean): number {
    this.hush(); const c = this.ctx, b = this.said.get(key); if (!b || !c) return 0; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.connect(g).connect(this.speech); if (far) { const w = c.createGain(); w.gain.value = 0.22; g.connect(w).connect(this.wet); } s.start(); const me = (this.speaking = { s, g });
    this.desk!.duck('voice', { music: MUSIC_RULES.duck.narration, ambience: 0.5, sfx: 0.8 }, 0.2); s.onended = () => { g.disconnect(); if (this.speaking === me) { this.speaking = null; this.desk!.duck('voice', null, 0.6); } }; return b.duration;
  }
  /** Speaks a line as soon as it can be had. Too late is not at all. */
  async speak(key: string, far: boolean) { this.hush(); if (!this.has(key) || !this.ctx) return; const word = ++this.word, asked = performance.now(); await this.learn([key]); if (word === this.word && performance.now() - asked < 1500) this.say(key, far); }
  /** Silence, at once: what is being said stops, and so does anything that was about to be. */
  hush() { this.word++; const v = this.speaking; if (!v || !this.ctx) return; this.speaking = null; const t = this.ctx.currentTime; v.g.gain.setValueAtTime(1, t); v.g.gain.linearRampToValueAtTime(0, t + 0.02); v.s.stop(t + 0.03); this.desk!.duck('voice', null, 0.4); }
  /** Lets go of the spoken lines of a page that is over. */
  forgetLines(keys: readonly string[]) { for (const k of keys) { this.lines.delete(k); this.said.delete(k); } }

  /** 0 = ordinary time, 1 = time bent: wind, drums and enemies fall behind a veil. */
  setBend(k: number) { if (!this.ctx || Math.abs(k - this.bent) < 0.01) return; this.bent = k; const t = this.ctx.currentTime; for (const f of this.veils) f.frequency.setTargetAtTime(20000 * (BEND_LOOK.pitch / 20000) ** k, t, 0.03); for (const g of this.bends) g.gain.setTargetAtTime(1 + (BEND_LOOK.volume - 1) * k, t, 0.03); }
  /** Plays cues from a side (-1 left to 1 right) and a distance in metres. `mine` keeps them clear while time is bent. What is behind (`back` 1) is a little duller, as it is to ears. */
  from(side: number, metres: number, mine: boolean, play: () => void, back = 0) {
    const c = this.ctx; if (!c) return; const g = c.createGain(), p = c.createStereoPanner(), air = c.createBiquadFilter(); g.gain.value = 1 / (1 + Math.max(0, metres - 2) * 0.16);
    air.type = 'lowpass'; air.Q.value = 0.2; air.frequency.value = (18000 / (1 + Math.max(0, metres - 3) * 0.16)) * (1 - 0.6 * Math.max(0, back) * Math.min(1, metres / 3)); // distance takes the top off
    p.pan.value = Math.max(-0.75, Math.min(0.75, side)); g.connect(air).connect(p).connect(mine ? this.fx : this.world); this.out = g; try { play(); } finally { this.out = null; } setTimeout(() => { g.disconnect(); p.disconnect(); }, 6500);
  }
  /** 0 = dry, 1 = the hardest shower. */
  setRain(v: number) { if (this.ctx) this.rain.gain.setTargetAtTime(Math.min(1, v) * 1.1, this.ctx.currentTime, 0.5); }
  /** Thunder a long way off. `near` runs from 0 to 1. */
  thunder(near: number) { this.play('thunder', { gain: 0.5 + near * 0.7, rate: 0.85 + near * 0.15, lowpass: 300 + near * 900, wet: 0.5, out: this.airs }); }
  /** 0 = exploring, 1 = fighting. Drums follow, when the game's own composer is playing. */
  setIntensity(v: number, boss: boolean) { this.want = v; this.boss = boss; }
  /** How close the nearest flames are, 0 to 1. */
  setFire(v: number) { this.fireLevel = v; if (this.ctx) this.fire.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25); }

  private play(id: SoundId, o: Play = {}) {
    const c = this.ctx, b = this.bank; if (!c || !b) return; const takes = SOUNDS[id], now = o.at ?? c.currentTime;
    // Two of the same thing on the same instant only add up to something harsh.
    if (o.at === undefined && now - (this.recent.get(id) ?? -1) < 0.025) return; if (o.at === undefined) this.recent.set(id, now);
    let n = Math.floor(Math.random() * takes.length); if (takes.length > 1 && n === this.last.get(id)) n = (n + 1) % takes.length; this.last.set(id, n);
    const [at, len] = takes[n], s = c.createBufferSource(), g = c.createGain(), v = o.vary ?? 0.05, t = now + (o.delay ?? 0); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * v);
    g.gain.value = (o.gain ?? 1) * (o.at === undefined ? 0.88 + Math.random() * 0.24 : 1); let head: AudioNode = s;
    if (o.lowpass) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass; f.Q.value = 0.3; head = s.connect(f); }
    head.connect(g).connect(o.out ?? this.out ?? this.fx); const wet = o.wet ?? 0.18; if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.wet); }
    s.start(t, Math.max(0, at + this.shift), len);
  }

  // ---- cues ----
  swing(heavy: boolean, mine = true) { this.play(heavy ? 'swingHeavy' : 'swing', { vary: 0.09, gain: mine ? 1.5 : 1.1, wet: 0.08 }); }
  /** What the blow lands on. Armour is laid over it by `armour`. */
  hit(power: 0 | 1 | 2) { this.play((['hitLight', 'hitHeavy', 'hitGreat'] as const)[power], { vary: 0.07, wet: 0.1 + power * 0.08 }); }
  hurt() { this.play('hurt', { vary: 0.03, wet: 0.08 }); }
  /** Steel meeting steel. */
  block() { this.play('clash', { vary: 0.07, wet: 0.2 }); }
  shield() { this.play('shield', { vary: 0.08, wet: 0.2 }); }
  armour(power: 0 | 1 | 2) { this.play('armour', { vary: 0.1, gain: 0.8 + power * 0.3, wet: 0.12 }); }
  mail() { this.play('mail', { vary: 0.12, delay: Math.random() * 0.03, wet: 0 }); }
  fist(hard: boolean, kick: boolean) { this.play(kick ? 'kick' : 'punch', { vary: 0.08, gain: hard ? 1.25 : 1, rate: hard && !kick ? 0.92 : 1, wet: 0.08 }); }
  /** A bare arm or leg through the air. */
  throwFist(kick: boolean) { this.play('fistAir', { vary: 0.1, rate: kick ? 0.78 : 1, gain: kick ? 1.5 : 1.1, wet: 0.03 }); }
  loose() { this.play('loose', { vary: 0.04, wet: 0.12 }); }
  drawBow() { this.play('draw', { vary: 0.06, wet: 0.04 }); }
  /** An arrow striking home, or striking stone. */
  arrowIn(body: boolean) { this.play(body ? 'arrowBody' : 'arrowHard', { vary: 0.07, wet: 0.14 }); }
  taken(great: boolean) { this.play(great ? 'take' : 'takeSoft', { wet: 0.08 }); }
  cloth() { this.play('cloth', { vary: 0.08, wet: 0 }); }
  grab() { this.play('grab', { vary: 0.03, wet: 0.05 }); }
  takedown(blade: boolean) { this.play(blade ? 'silence' : 'kick', { lowpass: blade ? undefined : 1400, gain: blade ? 1 : 0.7, wet: 0.06 }); }
  /** The gold waking in the sword: one struck bowl, then the chant. */
  glow() { this.play('bowl', { vary: 0, gain: 1.6, wet: 0.5 }); this.play('awakenRise', { vary: 0, gain: 0.7, delay: 1.2, wet: 0.5 }); }
  surge() { this.play('awaken', { vary: 0, wet: 0.5 }); this.play('voice', { vary: 0, gain: 1.3, wet: 0.5 }); }
  /** Ancestral Wrath: the chant gathering, then the blow and the ground under it. Where it lands, one struck bowl over the steel. */
  wrath(cast: boolean) { if (!cast) { this.play('awakenRise', { vary: 0, rate: 1.5, gain: 1.1, wet: 0.4 }); return; } this.play('swingHeavy', { vary: 0, gain: 2, rate: 0.8, wet: 0.2 }); this.play('awaken', { vary: 0, rate: 1.15, gain: 0.8, wet: 0.45 }); this.play('shock', { vary: 0, gain: 0.7, rate: 1.1, wet: 0.35 }); }
  blessedHit(great: boolean) { this.play('bowl', { vary: 0.03, rate: great ? 1 : 1.5, gain: great ? 1.1 : 0.4, wet: 0.4 }); }
  wardBurns() { this.play('shock', { vary: 0, rate: 0.85, wet: 0.5 }); this.play('death', { gain: 2, rate: 0.75, wet: 0.4, delay: 0.15 }); }
  fallen() { this.play('bodyfall', { vary: 0.08 }); }
  wonder() { this.play('wonder', { vary: 0.08 }); }
  /** The one sound a player must always know. Its pitch hardly moves. */
  parry() { this.play('parry', { vary: 0.012, wet: 0.35, gain: 1.05 }); }
  glint(perilous: boolean) { this.play(perilous ? 'peril' : 'glint', { vary: 0.02, wet: 0.2 }); }
  break() { this.play('break', { vary: 0.04, wet: 0.35 }); }
  /** A foe knocked off balance: plates jolting and a held breath. */
  stagger() { this.play('armour', { rate: 0.8, gain: 0.9, delay: 0.05 }); }
  execute(final: boolean) { this.play(final ? 'executeFinal' : 'execute', { vary: 0.03, wet: 0.3 }); }
  perfect(slowed: boolean) { this.play('perfect', { vary: 0.01, wet: 0.5 }); if (slowed) this.play('bend', { wet: 0.4, vary: 0.02 }); }
  awaken(peak: boolean) { this.play(peak ? 'awaken' : 'awakenRise', { vary: 0, wet: 0.4 }); }
  land(hard: boolean) { this.play('land', { gain: hard ? 1.7 : 1, rate: hard ? 0.88 : 1, wet: 0.08 }); }
  dodge(roll = false) { this.play('dodge', { gain: 1.4, vary: 0.1, wet: 0.05 }); if (roll) this.play('roll', { gain: 1.2, vary: 0.08, delay: 0.14, wet: 0.06 }); }
  /** What he wears, shifting as he moves. */
  gear(run: boolean) { this.play('gear', { vary: 0.12, gain: run ? 1.5 : 0.9, wet: 0 }); }
  step(heavy: boolean, run: boolean, ground: Ground = 'earth', mine = true) {
    if (heavy) { this.play('stepBrute', { vary: 0.08, wet: 0.1 }); return; } const id = ({ earth: ['stepEarth', 'runEarth'], stone: ['stepStone', 'runStone'], grass: ['stepGrass', 'runGrass'], wood: ['stepWood', 'runWood'] } as const)[ground][run ? 1 : 0];
    this.play(id, { vary: 0.1, wet: ground === 'stone' ? 0.12 : ground === 'wood' ? 0.08 : 0.03, gain: mine ? 1 : 0.8, rate: mine ? 1 : 0.9 });
  }
  shock() { this.play('shock', { wet: 0.35 }); }
  death() { this.play('death', { vary: 0.08, wet: 0.35 }); }
  growl(boss: boolean) { this.play(boss ? 'roar' : 'alert', { vary: 0.07, wet: 0.35 }); }
  heal() { this.play('heal', { vary: 0.02, wet: 0.2 }); }
  shrine() { this.play('shrine', { vary: 0, wet: 0.4 }); }
  ui() { this.play('ui', { wet: 0 }); }
  uiMove() { this.play('uiMove', { wet: 0, vary: 0.04 }); }
  uiStart() { this.play('uiStart', { wet: 0.3, vary: 0 }); }
  /** A place kept, an objective met. */
  kept() { this.play('kept', { wet: 0.3, vary: 0.02 }); }
  /** Somebody with a name has fallen for good. */
  fellDone() { this.play('fellDone', { wet: 0.4, vary: 0 }); }
  /** The Hollow General goes down, and the Ash fills him again. */
  hollowFalls() { this.play('bodyfall', { gain: 2, rate: 0.72, wet: 0.35 }); this.play('armour', { gain: 2, rate: 0.7, delay: 0.1, wet: 0.35 }); this.play('bowl', { gain: 1.2, rate: 0.5, vary: 0, delay: 0.5, wet: 0.6 }); }
  hollowFills() { this.play('refill', { gain: 1.3, vary: 0, wet: 0.45 }); }
  hollowRises() { this.play('roar', { gain: 1.2, rate: 0.86, vary: 0, wet: 0.5 }); this.play('awaken', { gain: 0.9, rate: 0.7, vary: 0, wet: 0.5 }); this.play('shock', { gain: 1.1, vary: 0, wet: 0.4 }); }
  lore() { this.play('lore', { vary: 0, wet: 0.35 }); }
  gate(done: boolean) { this.play(done ? 'gateShut' : 'gateMove', { vary: 0, wet: 0.35 }); }
  fall() { this.play('fall', { vary: 0.03 }); }
  died() { this.play('died', { vary: 0, wet: 0.4 }); }
  victory() { this.play('victory', { vary: 0, wet: 0.45 }); }

  /** The small sounds of an empty country: birds, walls letting go, wind through a hole, a drum and a clash far off that nobody living makes, and near a shrine, the dead. */
  private country(dt: number, A: Air) {
    if (!this.bank || this.paused) return;
    if (this.fireLevel > 0.25 && (this.pop -= dt) < 0) { this.pop = 0.25 + Math.random() * 1.6; this.play('ember', { out: this.airs, gain: this.fireLevel * (0.6 + Math.random()), vary: 0.2, wet: 0.05 }); }
    if (!A.open || (this.air -= dt) > 0) return; this.air = 8 + Math.random() * 15; const x = Math.random();
    const id: SoundId = A.holy ? (x < 0.6 ? 'elders' : x < 0.8 ? 'gust' : 'crows') : A.ruins ? (x < 0.38 ? 'crumble' : x < 0.58 ? 'gust' : x < 0.72 ? 'farSteel' : x < 0.86 ? 'farDrum' : 'crows') : x < 0.34 ? 'crows' : x < 0.52 ? 'creak' : x < 0.72 ? 'gust' : x < 0.84 ? 'farDrum' : x < 0.93 ? 'farSteel' : 'crumble';
    const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = Math.random() * 1.5 - 0.75; p.connect(this.airs); this.play(id, { out: p, vary: 0.1, wet: id === 'elders' ? 0.5 : 0.4, gain: 0.7 + Math.random() * 0.5 }); setTimeout(() => p.disconnect(), 9000);
  }

  /** The composer that stands in when a music file cannot be had: strings, chant and bowls. All are recordings in one key, so any may follow any. */
  private compose() {
    const c = this.ctx!, S: Score = SCORES[this.score], now = c.currentTime; if (this.score === 'silent' && this.hold.gain.value < 0.001) return; this.hold.gain.setTargetAtTime(S.hold * 0.9, now, 1.2); if (!this.bank) return;
    if (now >= this.chordAt) {
      const n = S.chords.length, [a, b] = S.every; if (n) {
        const put = (id: SoundId, gain: number, delay = 0, rate = 1) => this.play(id, { at: now + 0.02 + delay, gain: gain * S.level, vary: 0, rate, out: this.music, wet: 0.35 }), p = (x: number) => Math.random() < x;
        put(S.chords[this.step12++ % n], 1); if (p(S.voice)) put('voice', 0.75, 0.8 + Math.random() * 1.2); if (p(S.throat)) put('throat', 0.8, 1); if (p(S.bowl)) put('bowl', 0.9, p(0.5) ? 0 : 3.1); if (p(S.drum)) { put('drumLow', 0.9, 0, 0.72); if (S.drum === 1) put('drumLow', 0.55, (a + b) / 4, 0.66); }
      }
      this.chordAt = now + a + Math.random() * (b - a);
    }
  }

  /** Hand drums under a fight, scheduled a little ahead. The pattern is a 12/8 cycle with a call and an answer; it breathes instead of ticking. */
  update(dt: number, air: Air) {
    const c = this.ctx; if (!c) return;
    this.country(dt, air); this.compose(); if (this.score === 'silent') { this.intensity = 0; return; } this.intensity += (this.want - this.intensity) * Math.min(1, dt * (this.want > this.intensity ? 1.6 : 0.5));
    const len = 60 / (this.boss ? 146 : 122) / 2;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const i = this.beat % 12, bar = Math.floor(this.beat / 12) % 4, t = this.next + Math.random() * 0.008, v = this.intensity;
      if (v > 0.06 && this.bank) {
        const hit = (id: SoundId, g: number, rate = 1) => this.play(id, { at: t, gain: g * v * (0.85 + Math.random() * 0.3), rate, vary: 0.015, out: this.music, wet: 0.25 });
        if (i === 0 || (i === 6 && bar !== 3)) hit('drumLow', i ? 0.8 : 1);
        if (bar % 2 ? [3, 7, 9].includes(i) : [4, 10].includes(i)) hit('drumTom', 0.75, i > 6 ? 1.12 : 1);
        if ((bar === 1 || bar === 3) && [2, 5, 8, 11].includes(i) && Math.random() < 0.8) hit('drumMid', 0.6, 1 + (i % 3) * 0.05);
        if (i % 3 === 2 && Math.random() < 0.7) hit('shaker', 0.7);
        if (this.boss) { if ([1, 5, 8, 10].includes(i) && bar !== 2) hit('drumSlap', 0.8); if (i === 3 || i === 9) hit('drumLow', 0.6, 1.2); }
      }
      this.beat++; this.next += len;
    }
  }
}
