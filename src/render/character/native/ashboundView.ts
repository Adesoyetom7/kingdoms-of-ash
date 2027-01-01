import { Quaternion, Vector3 } from 'three';
import { BRACE, CORRUPTION, type FoeBody } from '../../../config/ashbound';
import { engaged } from '../../../sim/enemy';
import { clamp, dist2D, lerp } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Actor } from '../../../sim/types';
import { WEAPONS } from '../../../config/weapons';
import { AshboundAnimator } from './ashboundAnimator';
import type { AshboundModel } from './ashboundModel';
import { reach, turnInWorld } from './ik';
import { NativeView } from './nativeView';
import { WeaponSocket } from './weaponSocket';

const v = new Vector3(), w = new Vector3(), c = new Vector3(), p = new Vector3(), q = new Quaternion(), ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Cloth chains of the ruined royal war-skirt, hip to hem. No clip animates them. */
const chain = (a: number, b: number) => Array.from({ length: a - b + 1 }, (_, i) => `Bone_${String(a - i).padStart(3, '0')}`);

/**
 * Every official Ashbound: straggler, soldier, commander, brute and general. Each is one entry in BODIES; what differs is the clips, what is
 * in the right hand, and the left arm. A soldier's clips know nothing of a shield, so that arm is brought round to hold it between him and
 * Ade. The heavy ones were performed one-handed, so the other hand is brought to the haft wherever the arm can honestly reach it.
 */
export class AshboundView extends NativeView {
  readonly weapon: WeaponSocket; readonly shield: WeaponSocket | null = null; readonly motion: AshboundAnimator; readonly tip: Vector3; readonly base: Vector3;
  /** Light in the cracks of his body and shield. Never more than the painted fractures and the eyes. */
  private ember = { value: CORRUPTION.glow.calm as number }; private brace = 0; private high = 0; private open = 0; private held = 0;

  constructor(model: AshboundModel, readonly spec: FoeBody, size = 1, tone = 1) {
    super(model, (spec.height / spec.modelHeight) * size, spec.skirt.map(([a, b]) => chain(a, b)), ['Right', 'Left']);
    this.adopt(this.body, this.ember);
    this.weapon = new WeaponSocket(this.body, model.weapons, (o) => this.adopt(o, this.bladeGlow)); this.weapon.equip(spec.weapon ?? 'ashboundBlade'); if (!spec.weapon) this.weapon.show(false);
    if (spec.shield) { this.shield = new WeaponSocket(this.body, model.weapons, (o) => this.adopt(o, this.ember)); this.shield.equip(spec.shield); }
    this.uniforms.uGlowColor.value.setRGB(...(CORRUPTION.death.edge as unknown as [number, number, number])); this.tip = this.weapon.tip; this.base = this.weapon.base; this.motion = new AshboundAnimator(model.bank, spec);
    this.shade(tone);
  }

  update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3) {
    const adt = sim.frozen ? 0 : dt, s = a.state, b = a.brain!, M = this.motion, close = dist2D(a.pos, sim.hero.pos) < 16;
    M.update(a, adt, sim.frozen ? 1 / 60 : alpha / 60);
    const yaw = this.place(a, dt, alpha); this.root.updateMatrixWorld(true);
    this.fold(adt);
    const h = sim.hero.pos, look = s.name === 'move' || s.name === 'block' ? (engaged(a) || b.mode === 'alerted' ? { x: h.x, y: h.y + 1.6, z: h.z } : b.mode === 'suspicious' && b.seen ? { ...b.seen, y: b.seen.y + 1.5 } : null) : null;
    this.lookAt(look, adt);
    this.stand(a, sim, dt, adt, yaw);
    if (this.shield) this.raise(a, adt, yaw);
    if (close && this.spec.weapon) this.keepClear(a, adt, yaw);
    if (this.spec.heavy) this.grasp(a, adt);
    this.shield?.measure(); this.skirt.update(adt, wind, this.shield ? { at: this.shield.base, out: v.subVectors(this.shield.tip, this.shield.base).normalize().clone(), r: 0.36 } : undefined); this.root.updateMatrixWorld(true);
    this.weapon.measure(); this.shield?.measure(); if (!this.spec.weapon) this.knuckles();
    this.uniforms.uFlash.value *= Math.exp(-15 * dt); this.light(a, adt);
  }

  /** Brings the shield arm across. How far depends on what he is doing: fully behind a guard, hardly at all in mid-swing. */
  private raise(a: Actor, dt: number, yaw: number) {
    const s = a.state, b = a.brain!, k = s.attack; let want = 0, up = 0;
    if (s.name === 'block' || (s.name === 'move' && b.mode === 'guarding')) want = up = BRACE.guard;
    else if (s.name === 'move' && (engaged(a) || b.mode === 'alerted')) want = lerp(BRACE.stance, BRACE.run, clamp((this.motion.gaitSpeed - 2.4) / 1.4, 0, 1));
    else if (s.name === 'attack') want = s.t < k!.windup * 0.8 ? BRACE.windup : s.t < k!.windup + k!.active + 0.12 ? BRACE.strike : BRACE.recover;
    else if (s.name === 'recoil') want = 1;
    else if (s.name === 'hit') want = BRACE.struck;
    this.brace += (want - this.brace) * ease(want > this.brace ? 14 : 18, dt); this.high += (up - this.high) * ease(16, dt); this.open += ((s.name === 'recoil' && s.t < s.dur * 0.75 ? 1 : 0) - this.open) * ease(s.name === 'recoil' ? 20 : 9, dt); if (this.brace < 0.01) return;
    const [u, e, h] = this.arms.Left, was = [u, e, h].map((o) => o.quaternion.clone()), S = Math.sin(yaw), C = Math.cos(yaw), g = BRACE.low.map((x, i) => lerp(lerp(x, BRACE.high[i], this.high), BRACE.open[i], this.open));
    // The hand goes to a place measured from between the shoulders; the elbow stays out to the left and down.
    u.getWorldPosition(v); this.arms.Right[0].getWorldPosition(w); v.add(w).multiplyScalar(0.5); v.x += g[0] * C + g[2] * S; v.y += g[1]; v.z += -g[0] * S + g[2] * C;
    reach(u, e, h, v, c.set(C * 0.9 + S * 0.15, -0.6, -S * 0.9 + C * 0.15));
    // Then the forearm rolls until the face of the shield looks the way he does, tilted back a little.
    e.getWorldPosition(v); h.getWorldPosition(w); const along = w.sub(v).normalize(), flat = c.set(0, 0, -1).applyQuaternion(e.getWorldQuaternion(q)); flat.addScaledVector(along, -flat.dot(along)).normalize();
    const to = new Vector3(S + C * this.open * 0.8, 0.12, C - S * this.open * 0.8); to.addScaledVector(along, -to.dot(along)).normalize(); const angle = Math.atan2(v.crossVectors(flat, to).dot(along), flat.dot(to)); turnInWorld(e, q.setFromAxisAngle(along, angle));
    [u, e, h].forEach((o, i) => { q.copy(o.quaternion); o.quaternion.copy(was[i]).slerp(q, this.brace); }); u.updateMatrixWorld(true);
  }

  /** The left hand on the haft. Let go whenever the arm would have to be longer than it is, and while he is down. */
  private grasp(a: Actor, dt: number) {
    const along = WEAPONS[this.weapon.id].second; if (along === undefined) return; const s = a.state, free = ['dead', 'executed', 'broken', 'knockdown', 'arise', 'dormant', 'rise', 'phaseShift'].includes(s.name) || (s.name === 'attack' && s.attack!.id.endsWith('Kick'));
    const [u, e, h] = this.arms.Left, was = [u, e, h].map((o) => o.quaternion.clone()); this.weapon.hand.getWorldPosition(v); c.set(0, 0, 1).applyQuaternion(this.weapon.hand.getWorldQuaternion(q)); const k = this.figure.scale.x; v.addScaledVector(c, along * k);
    // The wrist sits behind the palm, so the arm stops a hand's breadth short of the haft.
    u.getWorldPosition(w); const far = v.distanceTo(w), len = (u.getWorldPosition(c).distanceTo(e.getWorldPosition(p)) + p.distanceTo(h.getWorldPosition(c))) * 1.02; v.addScaledVector(p.copy(v).sub(w).normalize(), -0.07 * k);
    const want = free ? 0 : clamp(1 - (far - 0.07 * k - len) / (0.12 * k), 0, 1); this.held += (want - this.held) * ease(want > this.held ? 9 : 14, dt); if (this.held < 0.01) return;
    reach(u, e, h, v); [u, e, h].forEach((o, i) => { q.copy(o.quaternion); o.quaternion.copy(was[i]).slerp(q, this.held); }); u.updateMatrixWorld(true);
  }
  /** Bare hands have no edge: trails and glints follow the fist or foot that is striking. */
  private knuckles() {
    const limb = this.motion.playing.clip === 'Spartan_Kick' ? 'mixamorigRightFoot' : /Rush$/.test(this.motion.playing.act) ? 'mixamorigLeftHand' : 'mixamorigRightHand', o = this.body.getObjectByName(limb)!; o.getWorldPosition(this.tip); o.parent!.getWorldPosition(this.base);
  }

  /** Calm on the road, brighter in a fight, a flare as a heavy blow gathers, guttering when his posture breaks, out when he dies. */
  private light(a: Actor, dt: number) {
    const s = a.state, G = CORRUPTION.glow, k = s.attack, heavy = !!k && k.reaction !== 'light' && s.t < k.windup + k.active, down = s.name === 'broken' || s.name === 'executed';
    const want = s.name === 'dead' ? 0 : a.brain!.ember !== undefined ? a.brain!.ember : s.name === 'dormant' ? 0.12 : down ? G.broken * (0.7 + 0.3 * Math.sin(s.t * 21) * Math.sin(s.t * 8.3)) : heavy ? G.strike : engaged(a) || a.brain!.mode === 'alerted' ? G.fight : G.calm;
    this.ember.value += (want * (this.spec.glow ?? 1) - this.ember.value) * ease(s.name === 'dead' ? 1.6 : 7, dt); const W = this.weapon.spec.glow; this.bladeGlow.value += ((s.name === 'dead' ? 0 : heavy ? W.heavy : W.rest) - this.bladeGlow.value) * ease(s.name === 'dead' ? 1.6 : 8, dt);
    const D = CORRUPTION.death; this.dissolve = s.name === 'dead' ? clamp((s.t - D.down[s.variant ?? 0] - D.lie) * D.rate, 0, 1.05) : 0; this.uniforms.uDissolve.value = this.dissolve; this.root.visible &&= this.dissolve < 1.02;
  }
  /** The middle of the shield's face, where blows land on it. */
  get face() { return this.shield ? this.shield.tip : this.base; }
  get debug() { return this.motion.playing; }
}
