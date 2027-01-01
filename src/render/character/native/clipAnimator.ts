import { Quaternion, Vector3 } from 'three';
import { GAIT, type Segment } from '../../../config/heroMotion';
import { clamp, lerp, smoothstep, wrap } from '../../../sim/math';
import type { Actor } from '../../../sim/types';
import { mix, Pose, type ClipBank } from './clipBank';

/** What is playing now, for the debug readout and for the layers that come after. */
export interface Playing { act: string; clip: string; time: number; length: number; fade: number }
/** One thing being done: `key` names it, and a change of key starts a cross-fade of `fade` seconds. */
export interface Act { key: string; fade: number; seg?: Segment; time?: number; air?: boolean; armFrom?: Segment }
/** Clips for standing and moving. A body without a sprint or a limp simply leaves them out. */
export interface GaitSet { idle: Segment; stance: Segment; guard: Segment; walk: Segment; run: Segment; wounded?: Segment; crouchIdle?: Segment; crouchWalk?: Segment; crouchLeft?: Segment; bowWalk?: Segment }
/** How it carries itself this frame. */
export interface Carriage { free: boolean; ready: boolean; guard: boolean; wounded?: boolean; raise?: number; /** Other ways to stand ready and to guard than the set's own. */ stance?: Segment; cover?: Segment;
  /** Low and quiet. `arms` is where the upper body comes from when he is not carrying the bow these clips were performed with. */ crouch?: boolean; arms?: Segment | null;
  /** The upper body of a drawn bow at this moment. The legs go on walking under it. */ aim?: Segment & { time: number } }

const Y = new Vector3(0, 1, 0), qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), qd = new Quaternion(), qe = new Quaternion();
const SPINE = ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2'], COUNTER = [0.36, 0.34, 0.3];

/**
 * What Ade and the Ashbound share: cross-fades, gaits and the mixing of upper and lower body. Subclasses only decide which
 * moment of which clip to show. Changing from one thing to another starts from the pose on screen, whatever that was, so any
 * move may interrupt any other without a snap; a clip can never restart by accident because its time is the state's own time.
 */
export abstract class ClipAnimator {
  readonly shown: Pose; readonly playing: Playing = { act: 'move', clip: 'Idle', time: 0, length: 4, fade: 1 };
  /** Which feet bear weight in the pose shown: 1 left, 2 right. */
  plant = 3;
  /** How much of the pose is walking or running, and how far the feet must be drawn in or out to match the ground. */
  stride = 0; strideScale = 1; legTurn = 0; ready = 0; upright = 1; gaitSpeed = 0;
  protected want: Pose; protected tmp: Pose; protected tmp2: Pose; protected up: Pose; protected off: Pose; protected gait: Pose; protected offH = new Float32Array(3);
  protected key = ''; protected t = 1; protected dur = 1; protected phase = 0; protected idleT = 0; protected speed = 0; protected warp = 0; protected back = false; protected guard = 0; protected wound = 0;
  /** How far down he is crouching and how far the bow is up, 0 to 1. */
  crouched = 0; aiming = 0; private aimed: (Segment & { time: number }) | null = null; private low: Pose; private bowed: Pose;
  protected spine: number[]; protected upper: boolean[]; protected swordArm: number[];

  protected floored = /^(dodge0|knockdown|arise|dead|traverse|guardBreak|execute|jump|broken|fall|rise|dormant)/;

  /** Where the feet are in their cycle, 0 when the left is furthest forward. */
  get beat() { return this.phase; }

  /** `size` is the body's height as a share of the one the strides were measured on. */
  constructor(protected bank: ClipBank, private set: GaitSet, private size = 1) {
    const n = bank.joints.length, P = () => new Pose(n); this.shown = P(); this.want = P(); this.tmp = P(); this.tmp2 = P(); this.up = P(); this.off = P(); this.gait = P(); this.low = P(); this.bowed = P();
    this.spine = SPINE.map((s) => bank.index.get(s)!);
    this.upper = bank.joints.map((j) => /Neck|Head|Shoulder|Arm|Hand/.test(j)); this.swordArm = bank.joints.flatMap((j, i) => (/Right(Shoulder|Arm|ForeArm|Hand)/.test(j) ? [i] : []));
    for (let i = 0; i < n; i++) this.off.q[i * 4 + 3] = 1;
  }

  /** Puts an act on screen, starting from whatever pose was there. Call `move` first: it is what shows when the act has no clip. */
  protected show(act: Act, dt: number) {
    const w = this.want;
    if (act.seg) {
      const s = act.seg; this.plant = this.bank.sample(s.clip, act.time!, w, { mirror: s.mirror, aim: s.aim, lift: s.lift, air: act.air });
      if (act.armFrom) { this.bank.sample(act.armFrom.clip, act.armFrom.from, this.tmp); this.graft(w, this.tmp, 1, true); }
      Object.assign(this.playing, { clip: s.clip, time: act.time!, length: this.bank.clips.get(s.clip)!.duration });
    } else w.copy(this.tmp2);
    if (act.key !== this.key) {
      // Remember how far the pose on screen is from the new one, and let that difference fade.
      if (this.key) for (let i = 0; i < w.n; i++) { qa.fromArray(w.q, i * 4).invert(); qb.fromArray(this.shown.q, i * 4); qa.premultiply(qb).toArray(this.off.q, i * 4); }
      for (let k = 0; k < 3; k++) this.offH[k] = this.key ? this.shown.h[k] - w.h[k] : 0;
      this.dur = this.key ? act.fade : 0.001; this.t = 0; this.key = act.key;
    }
    this.t += dt; const k = 1 - smoothstep(0, 1, this.t / this.dur); this.playing.act = act.key; this.playing.fade = 1 - k;
    this.shown.copy(w);
    if (k > 0.001) {
      for (let i = 0; i < w.n; i++) { qa.identity().slerp(qb.fromArray(this.off.q, i * 4), k).multiply(qc.fromArray(w.q, i * 4)).toArray(this.shown.q, i * 4); }
      for (let i = 0; i < 3; i++) this.shown.h[i] += this.offH[i] * k;
    }
    const want = act.seg ? 0 : smoothstep(0.1, 0.9, this.speed); this.stride += (want - this.stride) * (1 - Math.exp(-14 * dt));
    this.upright += ((this.floored.test(act.key) ? 0 : 1) - this.upright) * (1 - Math.exp(-10 * dt));
  }


  /** Standing, walking, running, sprinting, strafing and backing away, with or without the guard up. Kept running under everything else. */
  protected move(a: Actor, dt: number, W: Carriage) {
    const B = this.bank, out = this.tmp2, v = Math.hypot(a.vx, a.vz), free = W.free, S = this.set;
    this.speed += ((free ? v : v * 0.3) - this.speed) * (1 - Math.exp(-16 * dt)); const sp = this.speed; this.gaitSpeed = sp;
    this.guard += ((W.guard ? 1 : 0) - this.guard) * (1 - Math.exp(-(W.raise ?? 22) * dt)); this.ready += ((W.ready ? 1 : 0) - this.ready) * (1 - Math.exp(-5 * dt));
    this.crouched += ((W.crouch ? 1 : 0) - this.crouched) * (1 - Math.exp(-9 * dt)); this.aiming += ((W.aim ? 1 : 0) - this.aiming) * (1 - Math.exp(-(W.aim ? 13 : 9) * dt)); if (W.aim) this.aimed = W.aim; else if (this.aiming < 0.01) this.aimed = null;
    this.wound += ((W.wounded ? 1 : 0) - this.wound) * (1 - Math.exp(-3 * dt));

    // Which way the legs go compared with where he looks. Past a right angle they step backwards instead of twisting round.
    const rel = v > 0.3 && free ? wrap(Math.atan2(a.vx, a.vz) - a.yaw) : 0; if (Math.abs(rel) > (this.back ? 1.75 : 2.05)) this.back = true; else if (v > 0.3) this.back = false;
    const goal = this.back ? wrap(rel - Math.PI) : rel; this.warp += wrap(goal - this.warp) * (1 - Math.exp(-11 * dt));
    const hips = clamp(this.warp, -0.85, 0.85); this.legTurn = this.warp - hips;

    // Gaits share one cycle, matched foot to foot, so changing speed never breaks step.
    const run = smoothstep(2.0, 3.7, sp), C = GAIT.cadence, w = GAIT.walk;
    const cad = lerp(C.walk * Math.sqrt(clamp(sp / 1.75, 0.2, 2)), C.run * Math.sqrt(clamp(sp / 5, 0.5, 1.2)), run); const limp = !!S.wounded && this.wound > 0.5 && run < 0.5, quiet = S.crouchWalk ? this.crouched : 0, beat = limp ? Math.max(0.2, sp / GAIT.wounded.stride) : lerp(cad, sp / (GAIT.crouch.stride * this.size), quiet);
    this.phase = (this.phase + (this.back ? -1 : 1) * beat * dt + 1) % 1; this.idleT += dt;
    this.strideScale = limp ? 1 : quiet > 0.5 ? 1 : clamp(sp / cad / lerp(w.stride, GAIT.run.stride, run) / this.size, 0.35, 1.2);
    const loop = (n: 'walk' | 'run' | 'wounded', p: Pose) => { const c = S[n]!; return B.sample(c.clip, (this.phase + (n === 'wounded' ? 0 : GAIT[n].lead)) * c.to, p, { loop: true }); };
    let plant = 3, name = S.idle.clip as string, time = this.idleT % 4;
    // Stillness: an easy stance on the road, a low guard when blades are out, the raised guard when blocking.
    B.sample(S.idle.clip, this.idleT, out, { loop: true });
    if (this.ready > 0.01) { const st = W.stance ?? S.stance; B.sample(st.clip, st.from + (st.to - st.from) * (0.5 + 0.42 * Math.sin(this.idleT * 1.7)), this.tmp); this.blend(out, this.tmp, this.ready); if (this.ready > 0.5) { name = S.stance.clip; time = 0.12; } }
    if (this.guard > 0.01) { const G = W.cover ?? S.guard, still = G.to - G.from < 0.5; /* a short piece is a held pose */ if (still) B.sample(G.clip, (G.from + G.to) / 2 + (G.to - G.from) * 0.4 * Math.sin(this.idleT * 1.4), this.up); else B.sample(G.clip, this.idleT, this.up, { loop: true }); this.blend(out, this.up, this.guard); if (this.guard > 0.5) { name = S.guard.clip; time = this.idleT % 1.8; } }
    const go = smoothstep(0.1, 1.0, sp);
    if (go > 0.001) {
      const g = this.tmp, x = this.gait; let bits = loop(limp ? 'wounded' : 'walk', g);
      if (run > 0.001) { const r = loop('run', x); this.blend(g, x, run); if (run > 0.5) bits = r; }
      name = run > 0.5 ? S.run.clip : limp ? S.wounded!.clip : S.walk.clip; time = 0;
      // Turn the hips the way he is going and the chest back to where he is looking.
      this.yaw(g, hips);
      const hold = Math.max(this.guard, this.ready * 0.8 * (1 - smoothstep(3.0, 4.2, sp))); if (hold > 0.01) this.graft(g, out, hold, false);
      this.blend(out, g, go); if (go > 0.5) plant = bits;
    }
    if (quiet > 0.01) {
      const L = this.low, step = (c: Segment, p: Pose, mirror = false) => B.sample(c.clip, this.phase * B.clips.get(c.clip)!.duration, p, { loop: true, mirror }); let bits = 3; B.sample(S.crouchIdle!.clip, this.idleT, L, { loop: true });
      // Clips for a crouch stand lower than they walk, so stillness is brought up a little to meet the walk.
      if (go > 0.001) {
        const g = this.tmp, off = Math.abs(rel), side = smoothstep(0.7, 1.3, off) * (1 - smoothstep(1.85, 2.45, off)); bits = step(S.crouchWalk!, g); this.yaw(g, hips * (1 - side));
        if (side > 0.01) { const b = step(S.crouchLeft!, this.gait, rel < 0); this.blend(g, this.gait, side); if (side > 0.5) bits = b; } this.legTurn *= 1 - side * quiet;
        this.blend(L, g, go);
      }
      if (W.arms) { B.sample(W.arms.clip, (W.arms.from + W.arms.to) / 2, this.up, { aim: W.arms.aim }); this.graft(L, this.up, 0.85, false); }
      this.blend(out, L, quiet); if (quiet > 0.5) { plant = go > 0.5 ? bits : 3; name = go > 0.5 ? S.crouchWalk!.clip : S.crouchIdle!.clip; time = 0; }
    }
    if (this.aimed && this.aiming > 0.01) {
      const A = this.aimed, P = this.bowed; B.sample(A.clip, A.time, P, { aim: A.aim });
      if (quiet > 0.3) { B.sample(A.clip, A.time, this.up, { aim: A.aim }); P.copy(out); this.graft(P, this.up, 1, false); }
      else if (go > 0.001 && S.bowWalk) { const g = this.tmp, b = B.sample(S.bowWalk.clip, this.phase * B.clips.get(S.bowWalk.clip)!.duration, g, { loop: true, aim: S.bowWalk.aim }); this.yaw(g, hips); this.graft(g, P, 1, false); this.blend(P, g, go); if (go > 0.5 && this.aiming > 0.5) plant = b; }
      this.blend(out, P, this.aiming); if (this.aiming > 0.5) { name = A.clip; time = A.time; }
    }
    this.plant = plant; Object.assign(this.playing, { clip: name, time: go > 0.5 ? this.phase : time, length: go > 0.5 ? 1 : B.clips.get(name)!.duration });
  }
  protected blend(a: Pose, b: Pose, k: number) { for (let i = 0; i < a.q.length; i += 4) mix(a.q, i, b.q[i], b.q[i + 1], b.q[i + 2], b.q[i + 3], k); for (let i = 0; i < 3; i++) a.h[i] += (b.h[i] - a.h[i]) * k; }

  /** Turns the lower body about the vertical and hands the turn back up the spine, so the chest keeps its facing. */
  protected yaw(p: Pose, by: number) {
    if (Math.abs(by) < 1e-3) return;
    qa.fromArray(p.q, 0).premultiply(qb.setFromAxisAngle(Y, by)).toArray(p.q, 0); qc.copy(qa);
    this.spine.forEach((j, i) => { qd.fromArray(p.q, j * 4); qe.copy(qc).multiply(qd).premultiply(qb.setFromAxisAngle(Y, -by * COUNTER[i])); qd.copy(qc).invert().multiply(qe).toArray(p.q, j * 4); qc.copy(qe); });
  }

  /** Lays the chest, arms and head of one pose over another, keeping the chest's real direction rather than its angle to the hips. */
  protected graft(p: Pose, from: Pose, k: number, armOnly: boolean) {
    const mP = qa.fromArray(p.q, 0).clone(), mF = qb.fromArray(from.q, 0).clone();
    if (armOnly) { for (const j of this.swordArm) mix(p.q, j * 4, from.q[j * 4], from.q[j * 4 + 1], from.q[j * 4 + 2], from.q[j * 4 + 3], k); return; }
    const parent = mP.clone();
    this.spine.forEach((j) => { mP.multiply(qc.fromArray(p.q, j * 4)); mF.multiply(qd.fromArray(from.q, j * 4)); qe.copy(mP).slerp(mF, k); qc.copy(parent).invert().multiply(qe).toArray(p.q, j * 4); parent.copy(qe); });
    for (let j = 0; j < this.upper.length; j++) if (this.upper[j]) mix(p.q, j * 4, from.q[j * 4], from.q[j * 4 + 1], from.q[j * 4 + 2], from.q[j * 4 + 3], k);
  }
}
