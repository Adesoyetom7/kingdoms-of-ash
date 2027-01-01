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
/** The four ways legs can carry a body that looks straight ahead: forward, to its left, to its right, and back. */
const WAYS = [0, Math.PI / 2, -Math.PI / 2, Math.PI] as const;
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
  stride = 0; strideScale = 1; /** How far the hips ride above where the clip has them, in metres. The feet stay down and the legs reach. */ rise = 0; ready = 0; upright = 1; gaitSpeed = 0;
  protected want: Pose; protected tmp: Pose; protected tmp2: Pose; protected up: Pose; protected off: Pose; protected gait: Pose; protected offH = new Float32Array(3);
  protected key = ''; protected t = 1; protected dur = 1; protected phase = 0; protected idleT = 0; protected speed = 0; /** Which of the four ways he is stepping, how much of each is on screen, and how far each is turned to meet the true direction. */ protected way = 0; private share = [1, 0, 0, 0]; private turn = [0, 0, 0, 0]; protected guard = 0; protected wound = 0;
  /** How far down he is crouching and how far the bow is up, 0 to 1. */
  crouched = 0; aiming = 0; private aimed: (Segment & { time: number }) | null = null; private low: Pose; private bowed: Pose; private spare: Pose; private legs: number[];
  protected spine: number[]; protected upper: boolean[]; protected swordArm: number[];

  protected floored = /^(dodge0|knockdown|arise|dead|traverse|guardBreak|execute|jump|broken|fall|rise|dormant)/;

  /** Where the feet are in their cycle, 0 when the left is furthest forward. */
  get beat() { return this.phase; }

  /** `size` is the body's height as a share of the one the strides were measured on. */
  constructor(protected bank: ClipBank, private set: GaitSet, private size = 1) {
    const n = bank.joints.length, P = () => new Pose(n); this.shown = P(); this.want = P(); this.tmp = P(); this.tmp2 = P(); this.up = P(); this.off = P(); this.gait = P(); this.low = P(); this.bowed = P(); this.spare = P(); this.legs = ['Left', 'Right'].map((s) => bank.index.get(`mixamorig${s}UpLeg`)!);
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

    // Which way the legs go compared with where he looks: forward, sideways or back, whichever is nearest, and the hips turn through what is left.
    const moving = v > 0.3 && free, rel = moving ? wrap(Math.atan2(a.vx, a.vz) - a.yaw) : 0, sides = !!S.crouchLeft;
    if (moving) {
      const off = (i: number) => Math.abs(wrap(rel - WAYS[i])) - (i ? 0 : 0.2), had = this.share[this.way] > 0.05, tie = sides ? 0.98 : 1.83; // past the halfway line by a little, so he never dithers between two
      if (off(this.way) > tie || sp < 0.5) { let best = 0; for (let i = 0; i < 4; i++) if ((sides || i === 0 || i === 3) && off(i) < off(best)) best = i; if (best !== this.way) { this.way = best; if (this.share[best] < 0.02) this.turn[best] = wrap(rel - WAYS[best]); } }
      this.turn[this.way] += wrap(wrap(rel - WAYS[this.way]) - this.turn[this.way]) * (had ? 1 - Math.exp(-14 * dt) : 1);
    }
    { let sum = 0; for (let i = 0; i < 4; i++) { const want = i === this.way ? 1 : 0; this.share[i] = sp < 0.25 ? want : clamp(this.share[i] + Math.sign(want - this.share[i]) * Math.min(Math.abs(want - this.share[i]), dt / GAIT.change), 0, 1); sum += this.share[i]; } for (let i = 0; i < 4; i++) this.share[i] /= sum; }
    const aside = this.share[1] + this.share[2];

    // Gaits share one cycle, matched foot to foot, so changing speed never breaks step.
    const run = smoothstep(2.0, 3.7, sp), C = GAIT.cadence, w = GAIT.walk;
    const cad = lerp(lerp(C.walk * Math.sqrt(clamp(sp / 1.75, 0.2, 2)), C.run * Math.sqrt(clamp(sp / 5, 0.5, 1.2)), run * this.share[0]), C.side * clamp(sp / 1.74, 0.2, 2) ** 0.7, aside); const limp = !!S.wounded && this.wound > 0.5 && run < 0.5, quiet = S.crouchWalk ? this.crouched : 0, beat = limp ? Math.max(0.2, sp / GAIT.wounded.stride) : lerp(cad, sp / (lerp(GAIT.crouch.stride, GAIT.side.stride, aside) * this.size), quiet);
    // The cycle always runs forward; a step back is the same walk read the other way, met foot for foot. From a standstill he starts with his weight on the left.
    this.phase = sp < 0.12 ? GAIT.start : (this.phase + beat * dt) % 1; this.idleT += dt;
    this.strideScale = limp ? 1 : quiet > 0.5 ? 1 : clamp(sp / cad / lerp(lerp(w.stride, GAIT.run.stride, run * this.share[0]), GAIT.side.stride, aside) / this.size, 0.35, 1.3);
    let plant = 3, name = S.idle.clip as string, time = this.idleT % 4;
    // Stillness: an easy stance on the road, a low guard when blades are out, the raised guard when blocking.
    const I = S.idle; B.sample(I.clip, I.to - I.from < 1 ? I.from + (I.to - I.from) * (0.5 + 0.5 * Math.sin(this.idleT * 0.9)) : this.idleT, out, { loop: true, aim: I.aim });
    if (this.ready > 0.01) { const st = W.stance ?? S.stance; B.sample(st.clip, st.from + (st.to - st.from) * (0.5 + 0.42 * Math.sin(this.idleT * 1.7)), this.tmp, { aim: st.aim }); this.blend(out, this.tmp, this.ready); if (this.ready > 0.5) { name = S.stance.clip; time = 0.12; } }
    if (this.guard > 0.01) { const G = W.cover ?? S.guard, still = G.to - G.from < 0.5; /* a short piece is a held pose */ if (still) B.sample(G.clip, (G.from + G.to) / 2 + (G.to - G.from) * 0.4 * Math.sin(this.idleT * 1.4), this.up, { aim: G.aim }); else B.sample(G.clip, this.idleT, this.up, { loop: true, aim: G.aim }); this.blend(out, this.up, this.guard); if (this.guard > 0.5) { name = S.guard.clip; time = this.idleT % 1.8; } }
    const go = smoothstep(0.1, 1.0, sp);
    if (go > 0.001) {
      const g = this.tmp, bits = this.tread(g, false, run, limp);
      name = aside > 0.5 ? S.crouchLeft!.clip : run * this.share[0] > 0.5 ? S.run.clip : limp ? S.wounded!.clip : S.walk.clip; time = 0;
      const hold = Math.max(this.guard, this.ready * 0.8 * (1 - smoothstep(3.0, 4.2, sp))); if (hold > 0.01) this.graft(g, out, hold, false);
      this.blend(out, g, go); if (go > 0.5) plant = bits;
    }
    if (quiet > 0.01) {
      const L = this.low; let bits = 3; B.sample(S.crouchIdle!.clip, this.idleT, L, { loop: true, aim: S.crouchIdle!.aim });
      if (go > 0.001) { bits = this.tread(this.tmp, true, 0, false); this.blend(L, this.tmp, go); }
      if (W.arms) { B.sample(W.arms.clip, (W.arms.from + W.arms.to) / 2, this.up, { aim: W.arms.aim }); this.graft(L, this.up, 0.85, false); }
      this.blend(out, L, quiet); if (quiet > 0.5) { plant = go > 0.5 ? bits : 3; name = go > 0.5 ? (aside > 0.5 ? S.crouchLeft! : S.crouchWalk!).clip : S.crouchIdle!.clip; time = 0; }
    }
    if (this.aimed && this.aiming > 0.01) {
      const A = this.aimed, P = this.bowed; B.sample(A.clip, A.time, P, { aim: A.aim });
      if (quiet > 0.3 || (go > 0.3 && this.share[0] < 0.5)) { B.sample(A.clip, A.time, this.up, { aim: A.aim }); P.copy(out); this.graft(P, this.up, 1, false); }
      else if (go > 0.001 && S.bowWalk) { const g = this.tmp, b = B.sample(S.bowWalk.clip, (this.phase + GAIT.bow.lead) * B.clips.get(S.bowWalk.clip)!.duration, g, { loop: true, aim: S.bowWalk.aim }); this.face(g, this.turn[0]); this.graft(g, P, 1, false); this.blend(P, g, go); if (go > 0.5 && this.aiming > 0.5) plant = b; }
      this.blend(out, P, this.aiming); if (this.aiming > 0.5) { name = A.clip; time = A.time; }
    }
    this.rise = GAIT.side.rise * aside * go * (1 - quiet) * (sides ? 1 : 0); this.plant = plant; Object.assign(this.playing, { clip: name, time: go > 0.5 ? this.phase : time, length: go > 0.5 ? 1 : B.clips.get(name)!.duration });
  }

  /** The legs at this moment of the cycle: whichever of forward, sideways and back are on screen, mixed foot for foot. Says which feet bear weight. */
  private tread(P: Pose, low: boolean, run: number, limp: boolean) {
    const B = this.bank, S = this.set, f = this.phase, at = (c: Segment, x: number, p: Pose, mirror = false) => B.sample(c.clip, x * (low || c === S.crouchLeft ? B.clips.get(c.clip)!.duration : c.to), p, { loop: true, mirror }); let sum = 0, bits = 3, top = 0;
    for (let i = 0; i < 4; i++) {
      const k = this.share[i]; if (k < 0.004) continue; const p = sum ? this.spare : P; let b: number;
      if (i === 1 || i === 2) b = at(S.crouchLeft!, f + GAIT.side.lead[i - 1], p, i === 2);
      else if (low) b = at(S.crouchWalk!, i ? GAIT.crouch.back - f : f + GAIT.crouch.lead, p);
      else if (limp) b = at(S.wounded!, i ? -f : f, p);
      else { b = at(S.walk, i ? GAIT.walk.back - f : f + GAIT.walk.lead, p); if (run > 0.001 && !i) { const r = at(S.run, f + GAIT.run.lead, this.gait); this.blend(p, this.gait, run); if (run > 0.5) b = r; } }
      this.face(p, this.turn[i]); sum += k; if (p !== P) this.blend(P, p, k / sum); if (k > top) { top = k; bits = b; }
    }
    return bits;
  }

  /** Points the legs a little away from where he looks. The hips take what a waist allows; the rest is turned at the top of each thigh, so that knee, shin and foot all go the same way. */
  private face(p: Pose, by: number) {
    const hips = clamp(by, -0.85, 0.85), rest = by - hips; this.yaw(p, hips); if (Math.abs(rest) < 1e-3) return;
    qa.fromArray(p.q, 0); qb.copy(qa).invert().multiply(qc.setFromAxisAngle(Y, rest)).multiply(qa); for (const j of this.legs) qd.fromArray(p.q, j * 4).premultiply(qb).toArray(p.q, j * 4);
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
