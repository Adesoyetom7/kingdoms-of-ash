import { Quaternion, Vector3 } from 'three';
import { ATTACK_CLIPS, FADES, FINISHER_HIT, GAIT, STATE_CLIPS as S, type Segment } from '../../../config/heroMotion';
import { PLAYER } from '../../../config/tuning';
import { attackClipTime } from '../../../sim/heroMotion';
import { clamp, lerp, smoothstep, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Actor } from '../../../sim/types';
import { mix, Pose, type ClipBank } from './clipBank';

/** What is playing now, for the debug readout and for the layers that come after. */
export interface Playing { act: string; clip: string; time: number; length: number; fade: number }
interface Act { key: string; fade: number; seg?: Segment; time?: number; air?: boolean; armFrom?: Segment }

const Y = new Vector3(0, 1, 0), qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), qd = new Quaternion(), qe = new Quaternion();
const SPINE = ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2'], COUNTER = [0.36, 0.34, 0.3];

/**
 * Decides which moment of which clip Ade shows, from what the simulation says he is doing. It never decides anything the
 * other way round. Changing from one thing to another starts from the pose on screen, whatever that was, so any move may
 * interrupt any other without a snap; a clip can never restart by accident because its time is the state's own time.
 */
export class HeroAnimator {
  readonly shown: Pose; readonly playing: Playing = { act: 'move', clip: 'Idle', time: 0, length: 4, fade: 1 };
  /** Which feet bear weight in the pose shown: 1 left, 2 right. */
  plant = 3;
  /** How much of the pose is walking or running, and how far the feet must be drawn in or out to match the ground. */
  stride = 0; strideScale = 1; legTurn = 0; ready = 0; upright = 1; gaitSpeed = 0;
  private want: Pose; private tmp: Pose; private tmp2: Pose; private up: Pose; private off: Pose; private gait: Pose; private offH = new Float32Array(3);
  private key = ''; private t = 1; private dur = 1; private phase = 0; private idleT = 0; private speed = 0; private warp = 0; private back = false; private guard = 0; private airT = 0; private wound = 0;
  private spine: number[]; private upper: boolean[]; private swordArm: number[];

  constructor(private bank: ClipBank) {
    const n = bank.joints.length, P = () => new Pose(n); this.shown = P(); this.want = P(); this.tmp = P(); this.tmp2 = P(); this.up = P(); this.off = P(); this.gait = P();
    this.spine = SPINE.map((s) => bank.index.get(s)!);
    this.upper = bank.joints.map((j) => /Neck|Head|Shoulder|Arm|Hand/.test(j)); this.swordArm = bank.joints.flatMap((j, i) => (/Right(Shoulder|Arm|ForeArm|Hand)/.test(j) ? [i] : []));
    for (let i = 0; i < n; i++) this.off.q[i * 4 + 3] = 1;
  }

  /** `lead` is the little time since the last simulation step, so motion is smooth at any frame rate. */
  update(a: Actor, sim: Simulation, dt: number, lead: number) {
    const act = this.choose(a, dt, lead), w = this.want;
    this.move(a, sim, dt);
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
    this.upright += ((/^(dodge0|knockdown|arise|dead|traverse|guardBreak|execute|jump)/.test(act.key) ? 0 : 1) - this.upright) * (1 - Math.exp(-10 * dt));
  }

  private choose(a: Actor, dt: number, lead: number): Act {
    const s = a.state, t = Math.max(0, s.t - 1 / 60 + lead), over = (seg: Segment, d: number, ease = 1) => seg.from + (seg.to - seg.from) * clamp(t / d, 0, 1) ** ease, F = FADES;
    this.airT = a.grounded || s.name === 'traverse' ? 0 : this.airT + dt;
    switch (s.name) {
      case 'attack': {
        const atk = s.attack!, c = ATTACK_CLIPS[atk.id]; if (!c) break;
        if (c.lead && t < atk.windup - c.lead.until) { const L = c.lead; return { key: `${atk.id}:lead`, fade: F.attack, seg: L, time: L.from + (L.to - L.from) * clamp(t / (atk.windup - L.until), 0, 1) }; }
        return { key: atk.id, fade: c.lead ? 0.1 : this.key.startsWith('light') || this.key === 'riposte' ? F.chain : F.attack, seg: c, time: attackClipTime(atk.id, atk, t) };
      }
      case 'dodge': {
        if (s.variant === 1) { const left = s.dirX! > 0; return { key: left ? 'dodge1L' : 'dodge1R', fade: F.dodge, seg: { ...S.step, mirror: !left }, time: over(S.step, s.dur * 0.92), armFrom: left ? undefined : S.stance }; }
        return s.variant === 2 ? { key: 'dodge2', fade: F.dodge, seg: S.sway, time: over(S.sway, s.dur) } : { key: 'dodge0', fade: F.dodge, seg: S.roll, time: over(S.roll, s.dur) };
      }
      case 'deflect': return { key: `deflect${s.variant}`, fade: F.deflect, seg: { ...S.deflect, aim: s.variant ? 0.24 : -0.14 }, time: over(S.deflect, s.dur, 0.8) };
      case 'block': if (s.variant === 1 && t < 0.22) return { key: 'guardHit', fade: 0.04, seg: S.guardHit, time: over(S.guardHit, 0.22, 0.6) }; break;
      case 'hit': {
        if (s.variant === 1) return { key: 'hitHeavy', fade: F.hit, seg: S.hitHeavy, time: over(S.hitHeavy, s.dur, 0.8), armFrom: S.stance };
        const side = Math.abs(s.dirX ?? 0) > 0.6, seg: Segment = side ? { ...S.hitSide, mirror: s.dirX! > 0 } : S.hitFront;
        return { key: side ? `hitSide${s.dirX! > 0 ? 'L' : 'R'}` : 'hitFront', fade: F.hit, seg, time: over(seg, s.dur, 0.8), armFrom: S.stance };
      }
      case 'knockdown': return { key: 'knockdown', fade: F.knockdown, seg: S.knockdown, time: over(S.knockdown, s.dur * 0.92) };
      case 'arise': return { key: 'arise', fade: F.arise, seg: S.arise, time: over(S.arise, s.dur) };
      case 'guardBreak': return { key: 'guardBreak', fade: F.guardBreak, seg: S.guardBreak, time: over(S.guardBreak, s.dur * 0.9) };
      case 'dead': return { key: 'dead', fade: F.dead, seg: S.dead, time: Math.min(S.dead.to, S.dead.from + t) };
      case 'jump': {
        const c = S.jump, air = (2 * PLAYER.jump.speed) / 22;
        return { key: 'jump', fade: F.jump, seg: c, air: true, time: s.fired ? c.to + Math.min(0.34, (t - s.charge!) * 1.5) : c.from + (c.to - c.from) * Math.min(1, t / air) };
      }
      case 'traverse': {
        const k = t / s.dur, seg = (key: string, c: Segment, u: number): Act => ({ key: `traverse-${key}`, fade: F.traverse, seg: c, air: true, time: c.from + (c.to - c.from) * clamp(u, 0, 1) });
        if (s.link!.kind === 'leap') return seg('leap', S.leap, k); if (s.reverse) return seg('drop', S.drop, k);
        return k < 0.26 ? seg('grab', S.grab, k / 0.26) : seg('climb', S.climb, (k - 0.26) / 0.74);
      }
      case 'execute': {
        const c = s.variant ? S.finisherGreat : S.finisher, h = s.variant ? FINISHER_HIT.finisherGreat : FINISHER_HIT.finisher, at = PLAYER.execution.impactAt;
        return { key: s.variant ? 'executeGreat' : 'execute', fade: F.execute, seg: c, time: t < at ? lerp(c.from, h, (t / at) ** 1.25) : Math.min(c.to, lerp(h, c.to, (t - at) / (s.dur - at))) };
      }
      case 'interact': if (s.variant === 1) { const down = 0.45, up = s.dur - 0.75; return t < up ? { key: 'kneel', fade: F.interact, seg: S.kneel, time: over(S.kneel, down) } : { key: 'rise', fade: 0.2, seg: S.rise, time: lerp(S.rise.from, S.rise.to, (t - up) / 0.75) }; } break;
      case 'ability': return { key: 'ability', fade: F.ability, seg: S.shout, time: over(S.shout, s.dur) };
    }
    if (this.airT > 0.22) return { key: 'fall', fade: 0.2, seg: S.jump, air: true, time: 2.05 };
    // Coming back from a move settles more slowly the bigger the move was.
    const from = this.key; return { key: 'move', fade: /^(knock|arise|execute|ability|rise|dead)/.test(from) ? 0.35 : /^(dodge|jump|deflect|guardHit)/.test(from) ? 0.18 : F.move };
  }

  /** Standing, walking, running, sprinting, strafing and backing away, with or without the guard up. Kept running under everything else. */
  private move(a: Actor, sim: Simulation, dt: number) {
    const B = this.bank, out = this.tmp2, v = Math.hypot(a.vx, a.vz), foe = sim.player.lockId !== null, blocking = a.state.name === 'block', free = a.state.name === 'move' || blocking || a.state.name === 'heal';
    this.speed += ((free ? v : v * 0.3) - this.speed) * (1 - Math.exp(-16 * dt)); const sp = this.speed; this.gaitSpeed = sp;
    this.guard += ((blocking ? 1 : 0) - this.guard) * (1 - Math.exp(-22 * dt)); this.ready += ((sim.inCombat || foe ? 1 : 0) - this.ready) * (1 - Math.exp(-5 * dt));
    this.wound += ((a.hp / a.maxHp < PLAYER.wounded ? 1 : 0) - this.wound) * (1 - Math.exp(-3 * dt));

    // Which way the legs go compared with where he looks. Past a right angle they step backwards instead of twisting round.
    const rel = v > 0.3 && free ? wrap(Math.atan2(a.vx, a.vz) - a.yaw) : 0; if (Math.abs(rel) > (this.back ? 1.75 : 2.05)) this.back = true; else if (v > 0.3) this.back = false;
    const goal = this.back ? wrap(rel - Math.PI) : rel; this.warp += wrap(goal - this.warp) * (1 - Math.exp(-11 * dt));
    const hips = clamp(this.warp, -0.85, 0.85); this.legTurn = this.warp - hips;

    // Gaits share one cycle, matched foot to foot, so changing speed never breaks step.
    const run = smoothstep(1.9, 3.9, sp), fast = smoothstep(4.7, 6.7, sp) * 0.5, C = GAIT.cadence, w = GAIT.walk;
    const cad = lerp(lerp(C.walk * Math.sqrt(clamp(sp / 1.7, 0.2, 1.4)), C.run, run), C.sprint, fast * 2); const limp = this.wound > 0.5 && run < 0.5, beat = limp ? Math.max(0.2, sp / GAIT.wounded.stride) : cad;
    this.phase = (this.phase + (this.back ? -1 : 1) * beat * dt + 1) % 1; this.idleT += dt;
    this.strideScale = limp ? 1 : clamp(sp / cad / lerp(lerp(w.stride, GAIT.run.stride, run), GAIT.sprint.stride, fast), 0.35, 1.2);
    const loop = (n: 'walk' | 'run' | 'sprint' | 'wounded', p: Pose) => { const c = S[n]; return B.sample(c.clip, (this.phase + (n === 'wounded' ? 0 : GAIT[n].lead)) * c.to, p, { loop: true }); };
    let plant = 3, name = S.idle.clip as string, time = this.idleT % 4;
    // Stillness: an easy stance on the road, a low guard when blades are out, the raised guard when blocking.
    B.sample(S.idle.clip, this.idleT, out, { loop: true });
    if (this.ready > 0.01) { B.sample(S.stance.clip, 0.12 + 0.1 * Math.sin(this.idleT * 1.7), this.tmp); this.blend(out, this.tmp, this.ready); if (this.ready > 0.5) { name = S.stance.clip; time = 0.12; } }
    if (this.guard > 0.01) { B.sample(S.guard.clip, this.idleT, this.up, { loop: true }); this.blend(out, this.up, this.guard); if (this.guard > 0.5) { name = S.guard.clip; time = this.idleT % 1.8; } }
    const go = smoothstep(0.1, 1.0, sp);
    if (go > 0.001) {
      const g = this.tmp, x = this.gait; let bits = loop(limp ? 'wounded' : 'walk', g);
      if (run > 0.001) { const r = loop('run', x); this.blend(g, x, run); if (run > 0.5) bits = r; }
      if (fast > 0.001) { loop('sprint', x); this.blend(g, x, fast); }
      // A sword is carried, not pumped: the arm that holds it swings half as far.
      if (run > 0.01) { B.sample(S.run.clip, 0.3, this.up); for (const j of this.swordArm) mix(g.q, j * 4, this.up.q[j * 4], this.up.q[j * 4 + 1], this.up.q[j * 4 + 2], this.up.q[j * 4 + 3], 0.75 * run); }
      name = run > 0.5 ? (fast > 0.25 ? S.sprint.clip : S.run.clip) : limp ? S.wounded.clip : S.walk.clip; time = 0;
      // Turn the hips the way he is going and the chest back to where he is looking.
      this.yaw(g, hips);
      const hold = Math.max(this.guard, this.ready * 0.8 * (1 - smoothstep(4.4, 5.6, sp))); if (hold > 0.01) this.graft(g, out, hold, false);
      this.blend(out, g, go); if (go > 0.5) plant = bits;
    }
    this.plant = plant; Object.assign(this.playing, { clip: name, time: go > 0.5 ? this.phase : time, length: go > 0.5 ? 1 : B.clips.get(name)!.duration });
  }
  private blend(a: Pose, b: Pose, k: number) { for (let i = 0; i < a.q.length; i += 4) mix(a.q, i, b.q[i], b.q[i + 1], b.q[i + 2], b.q[i + 3], k); for (let i = 0; i < 3; i++) a.h[i] += (b.h[i] - a.h[i]) * k; }

  /** Turns the lower body about the vertical and hands the turn back up the spine, so the chest keeps its facing. */
  private yaw(p: Pose, by: number) {
    if (Math.abs(by) < 1e-3) return;
    qa.fromArray(p.q, 0).premultiply(qb.setFromAxisAngle(Y, by)).toArray(p.q, 0); qc.copy(qa);
    this.spine.forEach((j, i) => { qd.fromArray(p.q, j * 4); qe.copy(qc).multiply(qd).premultiply(qb.setFromAxisAngle(Y, -by * COUNTER[i])); qd.copy(qc).invert().multiply(qe).toArray(p.q, j * 4); qc.copy(qe); });
  }

  /** Lays the chest, arms and head of one pose over another, keeping the chest's real direction rather than its angle to the hips. */
  private graft(p: Pose, from: Pose, k: number, armOnly: boolean) {
    const mP = qa.fromArray(p.q, 0).clone(), mF = qb.fromArray(from.q, 0).clone();
    if (armOnly) { for (const j of this.swordArm) mix(p.q, j * 4, from.q[j * 4], from.q[j * 4 + 1], from.q[j * 4 + 2], from.q[j * 4 + 3], k); return; }
    const parent = mP.clone();
    this.spine.forEach((j) => { mP.multiply(qc.fromArray(p.q, j * 4)); mF.multiply(qd.fromArray(from.q, j * 4)); qe.copy(mP).slerp(mF, k); qc.copy(parent).invert().multiply(qe).toArray(p.q, j * 4); parent.copy(qe); });
    for (let j = 0; j < this.upper.length; j++) if (this.upper[j]) mix(p.q, j * 4, from.q[j * 4], from.q[j * 4 + 1], from.q[j * 4 + 2], from.q[j * 4 + 3], k);
  }
}
