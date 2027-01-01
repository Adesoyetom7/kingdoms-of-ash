import { TIME } from '../config/tuning';
import { clamp, smoothstep } from './math';

export type TimeCue = 'parry' | 'postureBreak' | 'kill' | 'execute' | 'finalBlow' | 'death' | 'wrath';

/**
 * The only owner of the speed of time. Three separate things can happen to it:
 * - hold: everything stands still for a few hundredths of a second when steel meets something;
 * - slow: everything slows, Ade included, for a moment of weight;
 * - bend: only the world slows and Ade does not. This is the reward for a perfect dodge.
 * reset() returns to normal at once. Death, return, pause, cutscenes and a new session all call it.
 */
export class TimeDilation {
  private hold = 0; private slow = { scale: 1, t: 0 }; private bent = 0; private rest = 0;

  freeze(t: number) { this.hold = Math.max(this.hold, t); }
  play(cue: TimeCue) { const c = TIME[cue]; if (this.slow.t <= 0 || c.scale <= this.slow.scale) this.slow = { scale: c.scale, t: c.time }; }
  /** Returns false if it was used too recently, so slow motion cannot be chained. */
  bend(): boolean { if (this.rest > 0) return false; this.bent = TIME.bend.time; this.rest = TIME.bend.time + TIME.bend.rest; return true; }

  get frozen() { return this.hold > 0; }
  /** Speed of everything, for effects that share it. */
  get scale() { return this.slow.t > 0 ? this.slow.scale : 1; }
  /** Speed of everyone but Ade. */
  get world() {
    if (this.bent <= 0) return 1;
    const b = TIME.bend, k = smoothstep(0, b.easeIn, b.time - this.bent) * smoothstep(0, b.easeOut, this.bent);
    return 1 - (1 - b.world) * clamp(k, 0, 1);
  }
  get bending() { return this.bent > 0; }

  /** Turns real seconds into game seconds. A hold is counted in real time, or slow motion would stretch it into a stall. */
  real(dt: number) { if (this.hold > 0) return dt; const s = this.scale; if (this.slow.t > 0) this.slow.t -= dt; return dt * s; }
  /** One simulation step. Returns false while the world holds still. */
  step(dt: number) { if (this.hold > 0) { this.hold -= dt; return false; } this.bent = Math.max(0, this.bent - dt); this.rest = Math.max(0, this.rest - dt); return true; }
  /** Ends any running effect but keeps the wait before the next one, so pausing cannot be used to chain them. */
  settle() { this.hold = 0; this.slow = { scale: 1, t: 0 }; this.bent = 0; }
  reset() { this.hold = 0; this.slow = { scale: 1, t: 0 }; this.bent = 0; this.rest = 0; }
}
