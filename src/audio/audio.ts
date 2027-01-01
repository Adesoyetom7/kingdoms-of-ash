import { BEND_LOOK } from '../config/impact';
import { SCORES, type Score, type ScoreId } from '../config/score';
import { SOUND_LOOPS, SOUND_MARK, SOUNDS, type SoundId } from '../config/soundBank';
import { VOICE } from '../config/voice';

interface Play { gain?: number; /** Playback speed: below 1 is deeper and slower. */ rate?: number; /** How much pitch may wander, up or down. */ vary?: number; /** Share sent to the room. */ wet?: number; delay?: number; out?: AudioNode; at?: number; lowpass?: number }
export type Ground = 'earth' | 'stone';

/**
 * Every sound is a recording (see docs/AUDIO.md), cut and layered into one file by art/audio/bake.py. Each cue has several takes;
 * the same take never plays twice running, and pitch and level wander a little every time.
 */
export class GameAudio {
  private ctx: AudioContext | null = null; private bank: AudioBuffer | null = null; private shift = 0; private file: Promise<ArrayBuffer | null> | null = null;
  private master!: GainNode; private fx!: GainNode; private wet!: GainNode; private music!: GainNode; private world!: GainNode; private veil!: BiquadFilterNode; private fire!: GainNode; private rain!: GainNode; private hold!: GainNode; private speech!: GainNode; private out: AudioNode | null = null; private bent = 0;
  private intensity = 0; private want = 0; private boss = false; private next = 0; private beat = 0; private paused = false; private volume = 0.8;
  private score: ScoreId = 'title'; private chordAt = 0; private step12 = 0; private musicLevel = 0.8; private air = 9; private lines = new Map<string, Promise<AudioBuffer | null>>(); private speaking: AudioBufferSourceNode | null = null;
  private last = new Map<SoundId, number>(); private recent = new Map<SoundId, number>();

  /** Fetches the recordings early, so nothing waits on them when the fighting starts. */
  preload() { this.file ??= fetch('audio/sounds.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); return this.file; }

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.18;
    this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.master);
    // The world's own sounds pass through a filter that closes while a perfect dodge bends time. Ade's do not.
    this.world = c.createGain(); this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 20000; this.veil.Q.value = 0.3; this.world.connect(this.veil).connect(this.master);
    // Open ground between ruins: one early slap from the walls, then a short dark tail.
    const len = Math.round(c.sampleRate * 1.5), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); let soft = 0; for (let i = 0; i < len; i++) { const u = i / len, k = 0.55 - 0.42 * u; soft += ((Math.random() * 2 - 1) - soft) * k; x[i] = soft * (1 - u) ** 4 * (i < c.sampleRate * 0.012 ? 0 : 1); } }
    const rev = c.createConvolver(); rev.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.5; this.wet.connect(rev).connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.musicLevel; this.music.connect(this.world);
    this.fire = c.createGain(); this.fire.gain.value = 0; this.fire.connect(this.world);
    this.rain = c.createGain(); this.rain.gain.value = 0; this.rain.connect(this.world); this.hold = c.createGain(); this.hold.gain.value = 0; this.hold.connect(this.music); this.speech = c.createGain(); this.speech.gain.value = 1.1; this.speech.connect(this.master);
    this.next = c.currentTime + 0.2;
    void this.preload().then((d) => d && c.decodeAudioData(d.slice(0))).then((b) => { if (b) this.ready(b); }).catch((e) => console.warn('Sound could not be read', e));
  }
  private ready(b: AudioBuffer) {
    // Decoders differ in how much silence they leave at the front. A click at a known place shows by how much.
    const d = b.getChannelData(0), until = Math.min(d.length, Math.round(b.sampleRate * 0.19)); let top = 0, at = 0; for (let i = 0; i < until; i++) if (Math.abs(d[i]) > top) { top = Math.abs(d[i]); at = i; }
    this.shift = top > 0.05 ? at / b.sampleRate - SOUND_MARK : 0; this.bank = b;
    for (const [k, to] of [['wind', this.world], ['fire', this.fire], ['rain', this.rain], ['hold', this.hold]] as const) { const s = this.ctx!.createBufferSource(), [a, n] = SOUND_LOOPS[k]; s.buffer = b; s.loop = true; s.loopStart = a + this.shift; s.loopEnd = a + n + this.shift; const g = this.ctx!.createGain(); g.gain.value = k === 'wind' ? 0.5 : 1; s.connect(g).connect(to); s.start(0, a + this.shift); }
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(this.paused ? v * 0.25 : v, this.ctx.currentTime, 0.05); }
  /** 0 = ordinary time, 1 = time bent: wind, drums and enemies fall behind a veil. */
  setBend(k: number) { if (!this.ctx || Math.abs(k - this.bent) < 0.01) return; this.bent = k; const t = this.ctx.currentTime; this.veil.frequency.setTargetAtTime(20000 * (BEND_LOOK.pitch / 20000) ** k, t, 0.03); this.world.gain.setTargetAtTime(1 + (BEND_LOOK.volume - 1) * k, t, 0.03); }
  /** Plays cues from a side (-1 left to 1 right) and a distance in metres. `mine` keeps them clear while time is bent. */
  from(side: number, metres: number, mine: boolean, play: () => void) {
    const c = this.ctx; if (!c) return; const g = c.createGain(), p = c.createStereoPanner(), air = c.createBiquadFilter(); g.gain.value = 1 / (1 + Math.max(0, metres - 2) * 0.16);
    air.type = 'lowpass'; air.Q.value = 0.2; air.frequency.value = 18000 / (1 + Math.max(0, metres - 3) * 0.16); // distance takes the top off
    p.pan.value = Math.max(-0.75, Math.min(0.75, side)); g.connect(air).connect(p).connect(mine ? this.fx : this.world); this.out = g; try { play(); } finally { this.out = null; } setTimeout(() => { g.disconnect(); p.disconnect(); }, 6500);
  }
  setMusic(v: number) { this.musicLevel = v; if (this.ctx) this.music.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08); }
  /** What is being played under the scene. A new mood lets the last chord ring out, then begins. */
  setScore(id: ScoreId) { if (id === this.score) return; const sudden = id === 'before' || id === 'fall' || id === 'vow'; this.score = id; this.step12 = 0; if (this.ctx) this.chordAt = Math.min(this.chordAt, this.ctx.currentTime + (sudden ? 0.1 : 1.6)); }
  /** 0 = dry, 1 = the hardest shower. */
  setRain(v: number) { if (this.ctx) this.rain.gain.setTargetAtTime(Math.min(1, v) * 1.1, this.ctx.currentTime, 0.5); }
  /** Thunder a long way off. `near` runs from 0 to 1. */
  thunder(near: number) { this.play('thunder', { gain: 0.5 + near * 0.7, rate: 0.85 + near * 0.15, lowpass: 300 + near * 900, wet: 0.5, out: this.world }); }
  /** Lets every spoken line of a scene be ready before it is needed. */
  learn(keys: readonly string[]) { for (const k of keys) if (VOICE[k] && !this.lines.has(k)) this.lines.set(k, fetch(`audio/voice/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((d) => (d && this.ctx ? this.ctx.decodeAudioData(d) : null)).catch(() => null)); }
  /** Speaks a line if there is a recording of it. The music leans back while it lasts. */
  async speak(key: string, far: boolean) {
    this.hush(); if (!VOICE[key] || !this.ctx) return; this.learn([key]); const asked = performance.now(), b = await this.lines.get(key)!, c = this.ctx; if (!b || performance.now() - asked > 1500) return;
    const s = c.createBufferSource(); s.buffer = b; s.connect(this.speech); if (far) { const w = c.createGain(); w.gain.value = 0.3; s.connect(w).connect(this.wet); } s.start(); this.speaking = s;
    const t = c.currentTime; this.music.gain.setTargetAtTime(this.musicLevel * 0.6, t, 0.15); this.music.gain.setTargetAtTime(this.musicLevel, t + b.duration, 0.5); s.onended = () => { if (this.speaking === s) this.speaking = null; };
  }
  hush() { if (!this.speaking) return; try { this.speaking.stop(); } catch { /* already over */ } this.speaking = null; }
  setPaused(p: boolean) { this.paused = p; this.setVolume(this.volume); }
  /** 0 = exploring, 1 = fighting. Drums follow. */
  setIntensity(v: number, boss: boolean) { this.want = v; this.boss = boss; }
  /** How close the nearest flames are, 0 to 1. */
  setFire(v: number) { if (this.ctx) this.fire.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25); }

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
  glint(perilous: boolean) { this.play(perilous ? 'peril' : 'glint', { vary: 0.04, wet: 0.2 }); }
  break() { this.play('break', { vary: 0.04, wet: 0.35 }); }
  /** A foe knocked off balance: plates jolting and a held breath. */
  stagger() { this.play('armour', { rate: 0.8, gain: 0.9, delay: 0.05 }); }
  execute(final: boolean) { this.play(final ? 'executeFinal' : 'execute', { vary: 0.03, wet: 0.3 }); }
  perfect(slowed: boolean) { this.play('perfect', { vary: 0.01, wet: 0.5 }); if (slowed) this.play('bend', { wet: 0.4, vary: 0.02 }); }
  awaken(peak: boolean) { this.play(peak ? 'awaken' : 'awakenRise', { vary: 0, wet: 0.4 }); }
  land(hard: boolean) { this.play('land', { gain: hard ? 1.7 : 1, rate: hard ? 0.88 : 1, wet: 0.08 }); }
  dodge() { this.play('dodge', { gain: 1.4, vary: 0.1, wet: 0.05 }); }
  step(heavy: boolean, run: boolean, ground: Ground = 'earth', mine = true) { if (heavy) { this.play('stepBrute', { vary: 0.08, wet: 0.1 }); return; } const stone = ground === 'stone'; this.play(run ? (stone ? 'runStone' : 'runEarth') : stone ? 'stepStone' : 'stepEarth', { vary: 0.1, wet: stone ? 0.12 : 0.03, gain: mine ? 1 : 0.8, rate: mine ? 1 : 0.9 }); }
  shock() { this.play('shock', { wet: 0.35 }); }
  death() { this.play('death', { vary: 0.08, wet: 0.35 }); }
  growl(boss: boolean) { this.play(boss ? 'roar' : 'alert', { vary: 0.07, wet: 0.35 }); }
  heal() { this.play('heal', { vary: 0.02, wet: 0.2 }); }
  shrine() { this.play('shrine', { vary: 0, wet: 0.4 }); }
  ui() { this.play('ui', { wet: 0 }); }
  lore() { this.play('lore', { vary: 0, wet: 0.35 }); }
  gate(done: boolean) { this.play(done ? 'gateShut' : 'gateMove', { vary: 0, wet: 0.35 }); }
  fall() { this.play('fall', { vary: 0.03 }); }
  died() { this.play('died', { vary: 0, wet: 0.4 }); }
  victory() { this.play('victory', { vary: 0, wet: 0.45 }); }

  /** Strings, chant and bowls, and the small sounds of an empty country. All are recordings in one key, so any may follow any. */
  private compose(dt: number) {
    const c = this.ctx!, S: Score = SCORES[this.score], now = c.currentTime; this.hold.gain.setTargetAtTime(S.hold * 0.9, now, 1.2); if (!this.bank) return;
    if (now >= this.chordAt) {
      const n = S.chords.length, [a, b] = S.every; if (n) {
        const put = (id: SoundId, gain: number, delay = 0, rate = 1) => this.play(id, { at: now + 0.02 + delay, gain: gain * S.level, vary: 0, rate, out: this.music, wet: 0.35 }), p = (x: number) => Math.random() < x;
        put(S.chords[this.step12++ % n], 1); if (p(S.voice)) put('voice', 0.75, 0.8 + Math.random() * 1.2); if (p(S.throat)) put('throat', 0.8, 1); if (p(S.bowl)) put('bowl', 0.9, p(0.5) ? 0 : 3.1); if (p(S.drum)) { put('drumLow', 0.9, 0, 0.72); if (S.drum === 1) put('drumLow', 0.55, (a + b) / 4, 0.66); }
      }
      this.chordAt = now + a + Math.random() * (b - a);
    }
    if (this.score === 'explore' && !this.paused && (this.air -= dt) < 0) { this.air = 14 + Math.random() * 26; const bird = Math.random() < 0.6; this.from(Math.random() * 1.4 - 0.7, bird ? 4 : 3, false, () => this.play(bird ? 'crows' : 'creak', { vary: 0.1, wet: 0.6 })); }
  }

  /** Hand drums under a fight, scheduled a little ahead. The pattern is a 12/8 cycle with a call and an answer; it breathes instead of ticking. */
  update(dt: number) {
    const c = this.ctx; if (!c) return;
    this.compose(dt); this.intensity += (this.want - this.intensity) * Math.min(1, dt * (this.want > this.intensity ? 1.6 : 0.5));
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
