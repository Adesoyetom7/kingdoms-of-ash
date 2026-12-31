import { BEND_LOOK } from '../config/impact';

/** All sound is synthesised, so the slice ships without audio files. Each method is one recognisable cue. */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private fx!: GainNode; private wet!: GainNode; private music!: GainNode; private world!: GainNode; private veil!: BiquadFilterNode; private out: AudioNode | null = null; private bent = 0;
  private noise!: AudioBuffer;
  private intensity = 0; private want = 0; private boss = false; private next = 0; private beat = 0; private paused = false;
  private volume = 0.8;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.master);
    // The world's own sounds pass through a filter that closes while a perfect dodge bends time. Ade's do not.
    this.world = c.createGain(); this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 20000; this.veil.Q.value = 0.3; this.world.connect(this.veil).connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    const rev = c.createConvolver(); rev.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.32; this.wet.connect(rev).connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.55; this.music.connect(this.world); this.music.connect(this.wet);
    this.ambience();
    this.next = c.currentTime + 0.2;
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(this.paused ? v * 0.25 : v, this.ctx.currentTime, 0.05); }
  /** 0 = ordinary time, 1 = time bent: wind, drums and enemies fall behind a veil. */
  setBend(k: number) { if (!this.ctx || Math.abs(k - this.bent) < 0.01) return; this.bent = k; const t = this.ctx.currentTime; this.veil.frequency.setTargetAtTime(20000 * (BEND_LOOK.pitch / 20000) ** k, t, 0.03); this.world.gain.setTargetAtTime(1 + (BEND_LOOK.volume - 1) * k, t, 0.03); }
  /** Plays cues from a side (-1 left to 1 right) and a distance in metres. `mine` keeps them clear while time is bent. */
  from(side: number, metres: number, mine: boolean, play: () => void) {
    const c = this.ctx; if (!c) return; const g = c.createGain(); g.gain.value = 1 / (1 + Math.max(0, metres - 2) * 0.16);
    const p = c.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, side)); g.connect(p).connect(mine ? this.fx : this.world); this.out = g; try { play(); } finally { this.out = null; } setTimeout(() => g.disconnect(), 6000);
  }
  setPaused(p: boolean) { this.paused = p; this.setVolume(this.volume); }
  /** 0 = exploring, 1 = fighting. Drums follow. */
  setIntensity(v: number, boss: boolean) { this.want = v; this.boss = boss; }

  private ambience() {
    const c = this.ctx!;
    for (const [f, g, rate] of [[320, 0.075, 0.07], [900, 0.022, 0.13]]) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.6 + rate;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.8; const v = c.createGain(); v.gain.value = g;
      const lfo = c.createOscillator(), la = c.createGain(); lfo.frequency.value = rate; la.gain.value = g * 0.6; lfo.connect(la).connect(v.gain); lfo.start();
      const lf = c.createGain(); lf.gain.value = f * 0.35; lfo.connect(lf).connect(bp.frequency);
      s.connect(bp).connect(v).connect(this.world); s.start();
    }
    for (const [f, g] of [[55, 0.05], [55.4, 0.05], [82.6, 0.02], [110.3, 0.012]]) { const o = c.createOscillator(), v = c.createGain(), lp = c.createBiquadFilter(); o.type = f > 60 ? 'triangle' : 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 190; v.gain.value = g; o.connect(lp).connect(v).connect(this.music); o.start(); }
  }

  // ---- building blocks ----
  private env(v: number, a: number, d: number, at: number, wet = 0.3, out: AudioNode = this.out ?? this.fx) {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + d); g.connect(out);
    if (wet) { const w = this.ctx!.createGain(); w.gain.value = wet; g.connect(w).connect(this.wet); } return g;
  }
  private tone(f0: number, f1: number, v: number, d: number, type: OscillatorType = 'sine', delay = 0, wet = 0.3, out?: AudioNode, at?: number) {
    if (!this.ctx) return; const t = (at ?? this.ctx.currentTime) + delay, o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d * 0.8);
    o.connect(this.env(v, 0.003, d, t, wet, out)); o.start(t); o.stop(t + d + 0.05);
  }
  private hiss(f0: number, f1: number, v: number, d: number, q = 1, delay = 0, a = 0.004, type: BiquadFilterType = 'bandpass', wet = 0.25, out?: AudioNode, at?: number) {
    if (!this.ctx) return; const t = (at ?? this.ctx.currentTime) + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    s.connect(f).connect(this.env(v, a, d, t, wet, out)); s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  private metal(base: number, v: number, d: number, delay = 0, wet = 0.6) { for (const [r, g] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.9, 0.2], [1.51, 0.4]]) this.tone(base * r * (0.995 + Math.random() * 0.01), base * r * 0.995, v * g, d * (1.1 - r * 0.08), 'sine', delay, wet); }

  // ---- cues ----
  swing(heavy: boolean) { const r = 0.9 + Math.random() * 0.2; this.hiss((heavy ? 380 : 700) * r, (heavy ? 1100 : 2300) * r, heavy ? 0.42 : 0.26, heavy ? 0.22 : 0.13, 1.6, 0, heavy ? 0.07 : 0.035); if (heavy) this.tone(74 * r, 130 * r, 0.14, 0.26, 'sine', 0, 0.2); }
  /** Weight comes from three layers: the thud of a body, the bite of the edge, and armour ringing after it. */
  hit(power: 0 | 1 | 2) {
    const r = 0.92 + Math.random() * 0.16; this.tone([170, 128, 98][power] * r, [48, 40, 30][power], [0.5, 0.82, 1][power], [0.14, 0.26, 0.42][power]); this.hiss(1500 * r, 300, [0.4, 0.58, 0.75][power], [0.1, 0.14, 0.2][power], 0.8, 0, 0.001, 'lowpass'); this.hiss(4200 * r, 1500, [0.2, 0.3, 0.38][power], 0.06, 2);
    if (power) { this.metal(236 * r, [0, 0.07, 0.11][power], [0, 0.3, 0.7][power], 0.008); this.hiss(700, 110, 0.35 * power, 0.22, 0.6, 0.02, 0.004, 'lowpass', 0.4); }
  }
  hurt() { this.tone(110, 38, 0.8, 0.25); this.hiss(900, 200, 0.5, 0.16, 0.7, 0, 0.001, 'lowpass'); }
  block() { this.metal(430 + Math.random() * 60, 0.15, 0.22, 0, 0.35); this.tone(150, 60, 0.45, 0.12); this.hiss(3000, 1200, 0.26, 0.07, 1); }
  /** A blade stopped by the shield: a low bronze gong with a wooden knock behind it, unlike any sound a wound makes. */
  shield() { const r = 0.95 + Math.random() * 0.1; this.metal(212 * r, 0.24, 0.42, 0, 0.5); this.metal(318 * r, 0.1, 0.3, 0.006, 0.4); this.tone(132 * r, 58, 0.7, 0.15); this.hiss(2400, 700, 0.34, 0.06, 0.9); }
  /** Plate under the blow, laid over the ordinary sound of a hit. */
  armour(power: 0 | 1 | 2) { const r = 0.9 + Math.random() * 0.2; this.metal(505 * r, [0.05, 0.09, 0.12][power], [0.12, 0.2, 0.34][power], 0.004, 0.35); this.hiss(3400 * r, 1700, [0.12, 0.2, 0.26][power], 0.05, 3, 0.006); }
  /** Loose plates shifting as a soldier runs. */
  mail() { this.metal(1250 + Math.random() * 500, 0.012, 0.07, Math.random() * 0.02, 0.1); }
  fallen() { this.tone(82, 36, 0.6, 0.2); this.metal(260, 0.08, 0.4, 0.01, 0.4); this.hiss(900, 240, 0.4, 0.2, 0.7); }
  wonder() { this.tone(96, 82, 0.13, 0.5, 'sawtooth', 0, 0.8); this.hiss(380, 260, 0.1, 0.45, 3, 0, 0.12); }
  /** The one sound a player must always know: a hard steel crack, then two blades ringing slightly apart so the note shimmers. */
  parry() {
    this.hiss(8200, 3600, 0.6, 0.035, 0.7, 0, 0.0005, 'highpass'); this.hiss(5200, 2100, 0.34, 0.11, 1.4);
    this.metal(1046, 0.21, 1.5, 0, 0.9); this.metal(1053, 0.16, 1.7, 0.004, 0.9); this.metal(1568, 0.09, 0.9, 0.012, 0.9);
    this.tone(110, 40, 0.85, 0.22); this.tone(3140, 3110, 0.05, 1.9, 'sine', 0.01, 1);
  }
  glint(perilous: boolean) { if (perilous) { this.tone(196, 185, 0.22, 0.6, 'sawtooth', 0, 0.8); this.tone(277, 262, 0.2, 0.6, 'sawtooth', 0, 0.8); this.metal(620, 0.1, 0.5); } else this.metal(1900, 0.045, 0.28, 0, 0.5); }
  break() { this.metal(330, 0.3, 1.4, 0, 1); this.tone(220, 40, 0.9, 0.55); this.hiss(5200, 300, 0.6, 0.4, 0.6); }
  execute(final: boolean) { this.tone(120, 30, 1, final ? 1.4 : 0.6); this.hiss(2400, 160, 0.8, final ? 0.9 : 0.35, 0.6, 0, 0.001, 'lowpass', 0.6); this.metal(260, 0.2, 1.2, 0.01, 1); if (final) this.metal(130, 0.3, 4, 0.05, 1); }
  perfect(slowed: boolean) { this.tone(520, 1040, 0.13, 0.5, 'sine', 0, 1); this.tone(780, 1560, 0.08, 0.6, 'sine', 0.05, 1); this.hiss(400, 2600, 0.22, 0.35, 1, 0, 0.1); if (slowed) { this.tone(92, 34, 0.7, 1.1, 'sine', 0.02, 0.6); this.hiss(2600, 180, 0.3, 0.9, 0.7, 0.05, 0.02, 'lowpass', 0.5); } }
  /** Heartbeat of the Awakening: a low swell, then a struck bell. */
  awaken(peak: boolean) { if (!peak) { this.tone(48, 96, 0.5, 0.95, 'triangle', 0, 0.7); this.hiss(160, 1500, 0.3, 0.3, 0.8, 0, 0.8); return; } this.shock(); for (const [i, f] of [220, 330, 440].entries()) this.metal(f, 0.1, 2.8, i * 0.03, 1); }
  land(hard: boolean) { this.tone(hard ? 84 : 105, 40, hard ? 0.5 : 0.24, 0.14, 'sine', 0, 0.1); this.hiss(900, 260, hard ? 0.34 : 0.18, 0.12, 0.7, 0, 0.003, 'bandpass', 0.1); }
  dodge() { this.hiss(500, 210, 0.3, 0.2, 0.9, 0, 0.03); }
  step(heavy: boolean, run: boolean) { const v = (heavy ? 0.3 : 0.085) * (run ? 1.5 : 1); this.tone(heavy ? 72 : 105, heavy ? 34 : 60, v, heavy ? 0.2 : 0.07, 'sine', 0, 0.1); this.hiss(1100 + Math.random() * 700, 480, v * 0.9, 0.065, 0.7, 0, 0.004, 'bandpass', 0.08); }
  shock() { this.tone(85, 26, 1, 0.8); this.hiss(700, 80, 0.9, 0.6, 0.5, 0, 0.002, 'lowpass', 0.5); }
  death() { this.hiss(900, 3600, 0.22, 1.5, 0.7, 0.2, 0.4); this.tone(140, 46, 0.3, 0.7, 'triangle'); }
  growl(boss: boolean) { this.tone(boss ? 92 : 118, boss ? 58 : 72, 0.24, boss ? 1.3 : 0.55, 'sawtooth', 0, 0.9); this.hiss(460, 240, 0.2, 0.5, 3, 0, 0.08); }
  heal() { for (const [i, f] of [330, 415, 494, 660].entries()) this.tone(f, f, 0.08, 0.9, 'sine', i * 0.07, 1); }
  shrine() { for (const [i, f] of [220, 330, 440, 554, 660].entries()) this.metal(f, 0.055, 2.6, i * 0.16, 1); this.hiss(300, 1400, 0.25, 1.2, 0.8, 0, 0.3); }
  ui() { this.tone(660, 640, 0.05, 0.12, 'triangle'); }
  lore() { this.metal(294, 0.07, 1.8, 0, 1); this.metal(440, 0.04, 1.8, 0.14, 1); }
  gate(done: boolean) { if (done) { this.shock(); this.metal(110, 0.2, 1.6, 0, 1); return; } for (let i = 0; i < 17; i++) { this.metal(150 + Math.random() * 50, 0.05, 0.16, i * 0.27, 0.5); this.tone(64, 46, 0.24, 0.2, 'triangle', i * 0.27, 0.4); } this.hiss(130, 190, 0.6, 4.2, 0.6, 0, 0.3, 'lowpass', 0.4); }
  fall() { this.hiss(400, 1300, 0.4, 0.5, 0.8, 0, 0.2); this.tone(90, 30, 0.8, 0.4, 'sine', 0.35); }
  died() { this.tone(98, 49, 0.4, 3, 'triangle', 0, 1); this.metal(98, 0.2, 4, 0.1, 1); }
  victory() { for (const [i, f] of [147, 220, 294, 370, 440].entries()) { this.tone(f, f, 0.1, 4.5, 'triangle', i * 0.4, 1); this.metal(f, 0.04, 3, i * 0.4, 1); } }

  /** Look-ahead drum sequencer. A 12/8 bell pattern carries both layers; the boss layer adds the talking drum. */
  update(dt: number) {
    const c = this.ctx; if (!c) return;
    this.intensity += (this.want - this.intensity) * Math.min(1, dt * (this.want > this.intensity ? 2.2 : 0.5));
    const len = 60 / (this.boss ? 152 : 132) / 2;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const i = this.beat % 12, bar = Math.floor(this.beat / 12) % 4, t = this.next, v = this.intensity, m = this.music;
      if (v > 0.06) {
        if ([0, 2, 4, 5, 7, 9, 11].includes(i)) this.tone(this.boss ? 830 : 760, 740, 0.05 * v, 0.07, 'triangle', 0, 0.3, m, t);
        if (i === 0 || i === 6 || (i === 9 && bar % 2)) { this.tone(96, 40, 0.75 * v, 0.34, 'sine', 0, 0.35, m, t); this.hiss(300, 120, 0.2 * v, 0.06, 0.8, 0, 0.001, 'lowpass', 0.1, m, t); }
        if ([3, 5, 8, 10].includes(i)) this.tone(190, 130, 0.24 * v, 0.13, 'sine', 0, 0.3, m, t);
        if (i % 2) this.hiss(5200, 4200, 0.05 * v, 0.03, 1.5, 0, 0.001, 'bandpass', 0.1, m, t);
        if (this.boss) {
          const line = [[0, 1.5], [3, 1.2], [5, 1.8], [8, 1.35], [10, 1.6]].find(([k]) => k === i);
          if (line && bar !== 3) this.tone(165 * line[1], 140 * line[1] * (i % 3 ? 1.25 : 0.8), 0.24 * v, 0.24, 'triangle', 0, 0.6, m, t);
          if (i === 0) { const f = [73.4, 73.4, 87.3, 65.4][bar]; this.tone(f, f, 0.22 * v, len * 11, 'sawtooth', 0, 0.9, m, t); this.tone(f * 1.5, f * 1.5, 0.08 * v, len * 11, 'sawtooth', 0, 0.9, m, t); }
        }
      }
      this.beat++; this.next += len;
    }
  }
}
