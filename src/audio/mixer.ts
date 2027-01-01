import { BUSES, type Bus, DEFAULT_LEVELS } from '../config/music';

/**
 * The desk every sound passes through. Five faders: master, music, narration, effects, ambience. Each sound joins exactly one of
 * the last four, and only the master reaches the speakers. Ducking and pausing move a second gain, so they never touch what the player chose.
 */
export class Mixer {
  readonly bus = {} as Record<Bus, GainNode>; private lean = {} as Record<Bus, GainNode>; private level: Record<Bus, number>; private muted = false; private ducks = new Map<string, Partial<Record<Bus, number>>>();
  constructor(readonly ctx: BaseAudioContext, levels: Partial<Record<Bus, number>> = {}) {
    this.level = { ...DEFAULT_LEVELS, ...levels };
    for (const b of BUSES) { const g = ctx.createGain(), l = ctx.createGain(); g.connect(l); this.bus[b] = g; this.lean[b] = l; g.gain.value = this.at(b); }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.18;
    for (const b of BUSES) this.lean[b].connect(b === 'master' ? comp : this.bus.master); comp.connect(ctx.destination);
  }
  /** Ears hear level as a curve, so a fader at half sounds like half. */
  private at(b: Bus) { return b === 'master' && this.muted ? 0 : this.level[b] ** 1.6; }
  set(b: Bus, v: number) { this.level[b] = Math.max(0, Math.min(1, v)); this.bus[b].gain.setTargetAtTime(this.at(b), this.ctx.currentTime, 0.04); }
  mute(on: boolean) { this.muted = on; this.bus.master.gain.setTargetAtTime(this.at('master'), this.ctx.currentTime, 0.02); }
  /** Leans some of the buses back for a named reason, or lets that reason go. Where several hold, the lowest wins. */
  duck(why: string, to: Partial<Record<Bus, number>> | null, seconds = 0.25) {
    if (to) this.ducks.set(why, to); else if (!this.ducks.delete(why)) return;
    for (const b of BUSES) this.lean[b].gain.setTargetAtTime(Math.min(1, ...[...this.ducks.values()].map((d) => d[b] ?? 1)), this.ctx.currentTime, seconds);
  }
}
