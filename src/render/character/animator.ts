import { engaged } from '../../sim/enemy';
import type { Simulation } from '../../sim/simulation';
import type { Actor, ActorState } from '../../sim/types';
import { clamp, lerp, smoothstep, wrap } from '../../sim/math';
import { ATTACK_CLIPS, STANCE, stateClips, type Kind } from './clips';
import { attackPhase, CH, mix, newPose, sample, type Pose } from './pose';

/** Seconds to blend into a state. Attacks snap in fast so the game answers the button at once. */
const BLEND: Partial<Record<ActorState['name'], number>> = {
  attack: 0.09, dodge: 0.06, block: 0.09, deflect: 0.03, hit: 0.03, recoil: 0.04, knockdown: 0.05, guardBreak: 0.04, broken: 0.2, execute: 0.14, executed: 0.14, dead: 0.08, move: 0.2,
};
/** States whose clips place the feet exactly; everywhere else feet plant in the world and take real steps. */
const AUTHORED_FEET = new Set<ActorState['name']>(['dodge', 'traverse', 'knockdown', 'dead', 'executed', 'broken', 'dormant', 'rise', 'phaseShift', 'interact']);

interface Foot { x: number; z: number; fx: number; fz: number; t: number }

export class Animator {
  readonly out = newPose();
  /** Called when a foot takes weight, with ground speed. */
  onStep?: (left: boolean, speed: number) => void;
  private from = newPose(); private target = newPose();
  private last: ActorState | null = null;
  private blendT = 1; private blendDur = 0.1;
  private clips: ReturnType<typeof stateClips>;
  private phase = 0; private ready = 0; private guard = 0; private cycle = 0;
  private vx = 0; private vz = 0; private lean = 0; private roll = 0; private lastYaw = 0; private lastSpeed = 0;
  private flinch = 0; private time = Math.random() * 10;
  private feet: Foot[] = [{ x: 0, z: 0, fx: 0, fz: 0, t: 1 }, { x: 0, z: 0, fx: 0, fz: 0, t: 1 }];
  private planted = false;
  private down = [true, true];

  constructor(private kind: Kind) {
    this.clips = stateClips(kind);
    this.out.set(STANCE[kind].relaxed);
  }

  /** A brief additive jolt for hits that do not interrupt. */
  jolt(v: number) { this.flinch = Math.max(this.flinch, v); }

  update(a: Actor, sim: Simulation, dt: number, x: number, z: number, yaw: number, scale: number, lead: number): Pose {
    const s = a.state, st = STANCE[this.kind], name = s.name;
    this.time += dt;
    if (s !== this.last) {
      const chained = this.last?.name === 'attack' && name === 'attack';
      this.from.set(this.out);
      // A finished spin or roll is a full turn; drop it so blending out does not unwind it.
      this.from[CH.spin] = wrap(this.from[CH.spin]); this.from[CH.tumble] = wrap(this.from[CH.tumble]);
      this.last = s; this.blendT = 0; this.blendDur = chained ? 0.12 : BLEND[name] ?? 0.15;
    }
    this.blendT += dt;

    const c = Math.cos(yaw), si = Math.sin(yaw), vx = (a.vx * c - a.vz * si) / scale, vz = (a.vx * si + a.vz * c) / scale;
    const k = 1 - Math.exp(-14 * dt);
    this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k;
    const speed = Math.hypot(this.vx, this.vz);
    const yawRate = dt > 0 ? wrap(yaw - this.lastYaw) / dt : 0; this.lastYaw = yaw;
    const accel = dt > 0 ? (speed - this.lastSpeed) / dt : 0; this.lastSpeed = speed;
    this.lean += (clamp(accel * 0.012, -0.16, 0.2) - this.lean) * (1 - Math.exp(-7 * dt));
    this.roll += (clamp(-yawRate * speed * 0.009, -0.24, 0.24) - this.roll) * (1 - Math.exp(-7 * dt));

    const fighting = a.faction === 'player' ? sim.inCombat || sim.player.lockId !== null : engaged(a) || ['alerted', 'suspicious'].includes(a.brain!.mode);
    this.ready += ((fighting ? 1 : 0) - this.ready) * (1 - Math.exp(-6 * dt));

    const t = this.target, T = s.t + lead, u = s.dur < 1e6 ? clamp(T / s.dur, 0, 1) : 0, C = this.clips;
    switch (name) {
      case 'attack': { const d = s.attack!; sample(t, ATTACK_CLIPS[d.id], attackPhase(T, d.windup, d.active, d.recovery)); if (s.charge) { t[CH.handR] += Math.sin(this.time * 60) * 0.006; } break; }
      case 'dodge': if (s.variant === 0) sample(t, C.roll, u); else this.step(t, st.ready, s, u); break;
      case 'block': if (s.variant === 1 && T < 0.3) sample(t, C.guardHit, T / 0.3); else this.locomotion(t, speed, dt); break;
      case 'deflect': sample(t, C.deflect[s.variant ?? 0], u); break;
      case 'heal': { sample(t, C.heal, u); this.walkUnder(t, speed, dt); break; }
      case 'interact': sample(t, s.variant === 1 ? C.pray : s.variant === 2 ? C.crank : C.reach, u); break;
      case 'traverse': sample(t, s.link!.kind === 'leap' || s.reverse ? C.leap : C.climb, u); break;
      case 'hit': sample(t, s.variant ? C.hitHeavy : C.hit, u); this.hitDirection(t, s, 1 - u); break;
      case 'recoil': sample(t, C.recoil, u); break;
      case 'knockdown': sample(t, C.knockdown, u); break;
      case 'guardBreak': sample(t, C.guardBreak, u); break;
      case 'broken': t.set(C.broken); t[CH.spine] += Math.sin(this.time * 5) * 0.05; t[CH.hip] += Math.sin(this.time * 2.1) * 0.02; break;
      case 'execute': sample(t, C.execute, u); break;
      case 'executed': sample(t, C.executed, u); break;
      case 'dormant': t.set(C.dormant); break;
      case 'rise': sample(t, C.rise, u); break;
      case 'phaseShift': sample(t, C.phaseShift, u); break;
      case 'dead': if (s.variant === 1) sample(t, C.executed, 1); else sample(t, C.fall, clamp(T / 1.1, 0, 1)); break;
      default: this.locomotion(t, speed, dt);
    }
    if (name !== 'dead') {
      const b = Math.sin(this.time * (fighting ? 2.6 : 1.7));
      t[CH.hip + 1] += b * 0.006; t[CH.spine] += b * 0.014;
    }

    const w = this.blendDur > 0 ? smoothstep(0, 1, this.blendT / this.blendDur) : 1;
    mix(this.out, this.from, t, w);
    if (this.flinch > 0.001) {
      this.out[CH.spine] -= this.flinch * 0.22; this.out[CH.head + 1] += this.flinch * 0.25; this.out[CH.hip + 2] -= this.flinch * 0.05;
      this.flinch *= Math.exp(-11 * dt);
    }
    this.plant(name, dt, x, z, yaw, scale, speed);
    return this.out;
  }

  private step(t: Pose, ready: Pose, s: ActorState, u: number) {
    t.set(ready);
    const a = Math.sin(Math.min(1, u * 1.25) * Math.PI), dx = s.dirX!, dz = s.dirZ!;
    t[CH.hip + 1] -= 0.16 * a; t[CH.spine] += dz * 0.35 * a; t[CH.spine + 2] -= dx * 0.4 * a; t[CH.hipRot + 2] -= dx * 0.14 * a;
    const reach = Math.sin(Math.min(1, u * 1.6) * Math.PI);
    for (const [f, sgn] of [[CH.footL, 1], [CH.footR, -1]] as const) {
      const lead = dx * sgn > 0.1 || (Math.abs(dx) <= 0.1 && sgn > 0) ? 1 : -1;
      t[f] += dx * 0.3 * reach * lead; t[f + 2] += dz * 0.34 * reach * lead; t[f + 1] += Math.max(0, Math.sin(u * Math.PI * 2 + (lead > 0 ? 0 : -1.2))) * 0.1;
    }
  }

  private hitDirection(t: Pose, s: ActorState, w: number) {
    // Clips are authored for a blow from the front; swing the reaction toward wherever it really came from.
    const back = s.dirZ! < 0 ? 1 : 0;
    t[CH.spine] += back * 0.7 * w; t[CH.hip + 2] += back * 0.14 * w; t[CH.spine + 2] += s.dirX! * 0.25 * w;
  }

  /** Walk, jog, sprint and strafe from one gait model: stride, duty and lift are functions of speed. */
  private locomotion(t: Pose, speed: number, dt: number) {
    const st = STANCE[this.kind], g = (this.last?.name === 'block' ? 1 : 0);
    this.guard += (g - this.guard) * (1 - Math.exp(-18 * dt));
    mix(t, st.relaxed, st.ready, this.ready);
    if (this.guard > 0.01) mix(t, t, st.guard, this.guard);
    this.gait(t, speed, dt, 1);
  }
  private walkUnder(t: Pose, speed: number, dt: number) { this.gait(t, speed, dt, 0); }

  private gait(t: Pose, speed: number, dt: number, arms: number) {
    const w = smoothstep(0.15, 1.1, speed);
    this.cycle = w;
    if (w <= 0) { this.phase = 0; this.down[0] = this.down[1] = true; return; }
    const heavy = this.kind === 'brute' ? 1 : 0;
    const run = smoothstep(2.0, 4.0, speed), sprint = smoothstep(4.8, 6.3, speed);
    const stride = lerp(lerp(1.25, 2.55, run), 3.5, sprint) * (speed < 1.5 ? 0.75 + 0.17 * speed : 1);
    const duty = lerp(lerp(0.62, 0.4, run), 0.32, sprint);
    this.phase = (this.phase + (speed / stride) * dt) % 1;
    const dx = this.vx / (speed || 1), dz = this.vz / (speed || 1), half = (stride * duty) / 2, lift = lerp(lerp(0.09, 0.2, run), 0.34, sprint);
    const swing = Math.sin(this.phase * Math.PI * 2);
    for (let i = 0; i < 2; i++) {
      const f = i ? CH.footR : CH.footL, side = i ? -1 : 1, ph = (this.phase + i * 0.5) % 1;
      let along: number, y = 0, pitch = 0;
      const down = ph < duty;
      if (down) { const q = ph / duty; along = lerp(half, -half, q); pitch = Math.max(0, q - 0.6) * lerp(1.1, 1.7, run) - Math.max(0, 0.15 - q) * 1.6 * (dz > 0.3 ? 1 : 0); }
      else { const q = (ph - duty) / (1 - duty), e = q * q * (3 - 2 * q); along = lerp(-half, half, e); y = Math.sin(Math.PI * Math.min(1, q * 1.12)) ** 1.2 * lift * (1 + 0.25 * run * (1 - q)); if (Number.isNaN(y)) y = 0; pitch = lerp(0.95 + run * 0.35, -0.24, smoothstep(0, 0.85, q)); }
      if (down && !this.down[i] && w > 0.4) this.onStep?.(i === 0, speed);
      this.down[i] = down;
      const width = lerp(0.1, 0.055, run) + heavy * 0.08;
      t[f] = lerp(t[f], side * width + dx * along, w); t[f + 1] = lerp(t[f + 1], y, w); t[f + 2] = lerp(t[f + 2], dz * along - 0.02 * run, w);
      const pc = i ? CH.pitchR : CH.pitchL; t[pc] = lerp(t[pc], pitch * (dz >= -0.3 ? 1 : 0.4), w);
    }
    const bob = Math.cos(this.phase * Math.PI * 4);
    t[CH.hip + 1] += w * (-0.02 - run * 0.055 - sprint * 0.03 + bob * lerp(-0.014, 0.03, run));
    t[CH.hip] += w * Math.sin(this.phase * Math.PI * 2 + 0.6) * lerp(0.022, 0.008, run);
    t[CH.hipRot + 1] = lerp(t[CH.hipRot + 1], swing * 0.12, w * run) + w * swing * 0.05;
    t[CH.hipRot + 2] += w * Math.cos(this.phase * Math.PI * 2) * 0.035;
    t[CH.spine] += w * (run * 0.12 + sprint * 0.16) + this.lean; t[CH.spine + 1] += w * -swing * lerp(0.12, 0.26, run); t[CH.spine + 2] += this.roll;
    if (!arms) return;
    const free = w * (1 - Math.min(1, this.guard)) * Math.max(run, 1 - this.ready);
    if (free > 0.01) {
      // Off-hand pumps; the sword hand trails low and wide so the blade never crosses the legs.
      const amp = lerp(lerp(0.17, 0.3, run), 0.42, sprint);
      const lz = 0.08 - swing * amp, rz = -0.02 + swing * amp * 0.62;
      const set = (c: number, v: [number, number, number], f: number) => { for (let i = 0; i < 3; i++) t[c + i] = lerp(t[c + i], v[i], f); };
      set(CH.handL, [0.27 - run * 0.03, lerp(0.86, 1.04, run) + Math.max(0, -swing) * 0.16 * run, lz + run * 0.08], free);
      set(CH.handR, [-0.33 - run * 0.04, lerp(0.86, 0.94, run) + Math.abs(swing) * 0.04, rz], free);
      set(CH.blade, [-0.22, lerp(-0.6, -0.34, run), lerp(0.62, -0.88, sprint)], free);
      set(CH.palmL, [0, 0.35 * run, 1], free);
    }
  }

  /**
   * Foot planting. When a clip or the body moves a foot target too far from where the foot stands, the foot
   * lifts and steps there. It is what stops characters skating during attacks, turns and slow strafes.
   */
  private plant(name: ActorState['name'], dt: number, x: number, z: number, yaw: number, scale: number, speed: number) {
    const o = this.out, c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    const free = AUTHORED_FEET.has(name) || this.cycle > 0.5 && (name === 'move' || name === 'block' || name === 'heal') && speed > 0.6 || Math.abs(o[CH.spin]) > 0.3 && Math.abs(o[CH.spin]) < 6.0;
    for (let i = 0; i < 2; i++) {
      const ch = i ? CH.footR : CH.footL, f = this.feet[i], other = this.feet[1 - i];
      const wx = x + o[ch] * c + o[ch + 2] * s, wz = z - o[ch] * s + o[ch + 2] * c;
      const off = Math.hypot(wx - f.x, wz - f.z) / scale;
      if (free || !this.planted || off > 1.2) { f.x = wx; f.z = wz; f.t = 1; continue; }
      if (f.t >= 1 && off > (other.t < 1 ? 0.42 : 0.15)) { f.t = 0; f.fx = f.x; f.fz = f.z; }
      let lift = 0;
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / (0.2 - Math.min(0.09, off * 0.12)));
        const e = f.t * f.t * (3 - 2 * f.t);
        f.x = lerp(f.fx, wx, e); f.z = lerp(f.fz, wz, e); lift = Math.sin(f.t * Math.PI) * 0.075;
        if (f.t >= 1) this.onStep?.(i === 0, 1.6);
      }
      const dx = f.x - x, dz = f.z - z, inv = 1 / (scale * scale);
      o[ch] = (dx * c - dz * s) * inv; o[ch + 2] = (dx * s + dz * c) * inv; o[ch + 1] = Math.max(o[ch + 1], lift);
    }
    this.planted = true;
  }
}
