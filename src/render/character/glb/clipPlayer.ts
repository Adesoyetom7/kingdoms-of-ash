import { FADE, FADE_DEFAULT, type Slot } from '../../../config/animations';
import { clamp, lerp, smoothstep, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Actor, ActorState } from '../../../sim/types';
import type { Kind } from '../clips';
import { newRig, type Dim, type Rig } from '../skeleton';
import { clipsFor, type ReadyClip, type ReadySet } from './clipLibrary';
import { blendRigs, copyRig, playClip } from './retarget';

/** Where in a clip to be when an attack is `t` seconds in, so the strike lands exactly when the game says it does. */
export function attackTime(c: { from?: number; to?: number; hit?: number }, length: number, t: number, windup: number, active: number, recovery: number) {
  const from = c.from ?? 0, to = c.to ?? length, hit = c.hit ?? from + (to - from) * 0.4, through = Math.min(to, hit + active);
  if (t < windup) return lerp(from, hit, t / windup);
  if (t < windup + active) return lerp(hit, through, (t - windup) / active);
  return lerp(through, to, clamp((t - windup - active) / recovery, 0, 1));
}

/**
 * Lays outside clips over the built-in motion. It only ever changes the pose: timing, movement, hits and cancels come
 * from the simulation. Every switch, from clip to clip or between a clip and built-in motion, cross-fades from the
 * pose on screen, so there is never a pop.
 */
export class ClipPlayer {
  private set: ReadySet; private any: boolean;
  private shown = newRig(); private from = newRig(); private goal = newRig(); private other = newRig();
  private slot: Slot | null = null; private state: ActorState | null = null; private fade = 1; private dur = 0.2; private cycle = 0; private time = 0;
  constructor(kind: Kind, private dim: Dim) { this.set = clipsFor(kind); this.any = Object.keys(this.set).length > 0; }

  apply(rig: Rig, a: Actor, sim: Simulation, dt: number) {
    if (!this.any) return;
    const s = a.state, want = this.choose(a, sim), slot = want && this.set[want] ? want : null;
    this.time += dt;
    if (slot !== this.slot || (slot && s !== this.state && !this.moving(slot))) {
      if (slot || this.slot) { copyRig(this.from, this.shown); this.fade = 0; this.dur = FADE[(slot ?? this.slot!).split(':')[0]] ?? FADE_DEFAULT; }
      this.slot = slot;
    }
    this.state = s; this.fade += dt;
    if (slot) { this.pose(this.goal, slot, a, dt); copyRig(rig, this.goal); }
    const w = smoothstep(0, 1, clamp(this.fade / this.dur, 0, 1));
    if (w < 1) blendRigs(rig, this.from, copyRig(this.other, rig), w, this.dim);
    copyRig(this.shown, rig);
  }
  private moving(s: Slot) { return s === 'idle' || s === 'ready' || s === 'walk' || s === 'run' || s === 'sprint'; }

  private choose(a: Actor, sim: Simulation): Slot | null {
    const s = a.state;
    switch (s.name) {
      case 'attack': return `attack:${s.attack!.id}`;
      case 'hit': return s.variant && this.set.hitHeavy ? 'hitHeavy' : 'hit';
      case 'block': return s.variant === 1 ? null : 'block';
      case 'dodge': case 'deflect': case 'heal': case 'knockdown': case 'guardBreak': case 'broken': case 'execute': case 'executed': case 'dead': return s.name;
      case 'move': {
        const speed = Math.hypot(a.vx, a.vz);
        if (speed < 0.3) return (sim.inCombat || a.faction === 'enemy') && this.set.ready ? 'ready' : 'idle';
        // Cycles face forward. Sideways and backward steps stay with the built-in gait, which plants each foot.
        if (Math.abs(wrap(Math.atan2(a.vx, a.vz) - a.yaw)) > 0.7) return null;
        return speed > 5.4 && this.set.sprint ? 'sprint' : speed > 2.6 && this.set.run ? 'run' : 'walk';
      }
      default: return null;
    }
  }

  private pose(out: Rig, slot: Slot, a: Actor, dt: number) {
    const c = this.set[slot]!, s = a.state, d = c.data, from = c.from ?? 0, to = c.to ?? d.duration;
    if (slot === 'idle' || slot === 'ready' || slot === 'broken' || slot === 'block') { playClip(out, d, from + (this.time % (to - from)), this.dim, true); return; }
    if (this.moving(slot)) {
      // Step rate follows the ground, and neighbouring gaits share one cycle so they can be mixed without crossing legs.
      const speed = Math.hypot(a.vx, a.vz), pace = (x: ReadyClip) => x.pace ?? (x.data.speed > 0.15 ? x.data.speed * this.dim.hipY : x === this.set.walk ? 1.6 : x === this.set.sprint ? 6.2 : 4.2);
      this.cycle = (this.cycle + (dt * speed) / pace(c) / (to - from)) % 1;
      playClip(out, d, from + this.cycle * (to - from), this.dim, true);
      const slow = slot === 'sprint' ? this.set.run : slot === 'run' ? this.set.walk : undefined;
      if (slow) {
        const w = smoothstep(pace(slow), pace(c), speed);
        if (w < 1) { const f = slow.from ?? 0, t = slow.to ?? slow.data.duration; playClip(this.other, slow.data, f + this.cycle * (t - f), this.dim, true); blendRigs(out, this.other, copyRig(scratch, out), w, this.dim); }
      }
      return;
    }
    if (s.attack && slot.startsWith('attack')) { playClip(out, d, attackTime(c, d.duration, s.t, s.attack.windup, s.attack.active, s.attack.recovery), this.dim); return; }
    const len = s.dur < 1e6 ? s.dur : to - from;
    playClip(out, d, from + clamp(s.t / len, 0, 1) * (to - from), this.dim);
  }
}
const scratch = newRig();
