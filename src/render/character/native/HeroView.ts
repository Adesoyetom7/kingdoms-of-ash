import { Quaternion, Vector3, type Object3D } from 'three';
import { CARRY, HERO } from '../../../config/heroMotion';
import { WEAPONS } from '../../../config/weapons';
import { clamp, lerp, smoothstep, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import { aimTarget } from '../../../sim/targeting';
import type { Actor } from '../../../sim/types';
import { HeroAnimator } from './heroAnimator';
import { weaponFor, type HeroModel } from './heroModel';
import { reach, turnInWorld } from './ik';
import { NativeView } from './nativeView';
import { WeaponSocket } from './weaponSocket';

const v = new Vector3(), w = new Vector3(), c = new Vector3(), q = new Quaternion(), Y = new Vector3(0, 1, 0);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** The three cloth chains in Ade's skeleton: back, right side, left side. */
const COAT = [['Bone_014', 'Bone_013', 'Bone_012', 'Bone_011'], ['Bone_018', 'Bone_017', 'Bone_016', 'Bone_015'], ['Bone_022', 'Bone_021', 'Bone_020', 'Bone_019']];

/** The official Ade. On top of the shared body he leans into speed, breathes harder when winded, carries his sword low out of a fight, and has a free hand to drink and touch with. */
export class HeroView extends NativeView {
  readonly weapon: WeaponSocket; readonly motion: HeroAnimator; readonly tip: Vector3; readonly base: Vector3;
  private lean = 0; private roll = 0; private lastV = 0; private lastYaw = 0; private breath = 0; private hand = 0; private low = 1; private curl = 0; private loose: [Object3D, Quaternion][];

  constructor(model: HeroModel) {
    super(model, HERO.height / HERO.modelHeight, COAT, ['Right']);
    this.loose = this.fist('Left', model.bank); this.adopt(this.body, { value: 0 });
    this.weapon = new WeaponSocket(this.body, model.weapons, (o) => this.adopt(o, this.bladeGlow)); this.weapon.equip(weaponFor(model, 'oathkeeper')); this.tip = this.weapon.tip; this.base = this.weapon.base;
    this.motion = new HeroAnimator(model.bank);
  }

  update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3) {
    const adt = sim.frozen ? 0 : dt; this.motion.update(a, sim, adt, sim.frozen ? 1 / 60 : alpha / 60);
    const yaw = this.place(a, dt, alpha);
    this.carry(a, sim, adt, yaw);
    this.root.updateMatrixWorld(true);
    this.pose(a, sim, adt, yaw);
    this.stand(a, sim, dt, adt, yaw);
    this.looseHand(adt); this.freeHand(a, adt, yaw);
    this.carrySword(a, adt, yaw); this.holdLedge(a, yaw);
    this.root.updateMatrixWorld(true);
    this.keepClear(a, adt, yaw);
    this.skirt.update(adt, wind); this.root.updateMatrixWorld(true);
    this.weapon.measure();
    this.uniforms.uFlash.value *= Math.exp(-15 * dt);
    const G = WEAPONS[this.weapon.id].glow, atk = a.state.attack, mighty = a.state.name === 'execute' || (a.state.name === 'attack' && atk!.reaction !== 'light' && a.state.t < atk!.windup + atk!.active + 0.1), charge = clamp((a.state.charge ?? 0) / 0.7, 0, 1);
    const power = Math.max(sim.abilities.active('ancestralAwakening') ? G.awake : 0, sim.player.focus > 0 ? G.focus : 0, mighty ? G.heavy * (1 + (a.state.name === 'attack' ? charge : 0)) : 0, G.rest); this.bladeGlow.value += (power - this.bladeGlow.value) * ease(6, dt);
  }

  /** Weight: he leans into speed and turns. */
  private carry(a: Actor, sim: Simulation, dt: number, yaw: number) {
    const sp = Math.hypot(a.vx, a.vz), free = a.state.name === 'move';
    if (dt > 0) {
      const push = clamp((sp - this.lastV) / dt, -20, 20), turn = clamp(wrap(yaw - this.lastYaw) / dt, -6, 6); this.lastV = sp;
      this.lean += ((free ? push * 0.006 + (sim.player.sprinting ? 0.05 : 0) : 0) - this.lean) * ease(7, dt); this.roll += ((free ? -turn * Math.min(sp, 7) * 0.0045 : 0) - this.roll) * ease(7, dt);
    }
    this.lastYaw = yaw; this.figure.rotation.set(this.lean, 0, this.roll);
  }

  private pose(a: Actor, sim: Simulation, dt: number, yaw: number) {
    const M = this.motion, live = a.state.name !== 'dead' ? 1 : 0, side = v.set(Math.cos(yaw), 0, -Math.sin(yaw)).clone();
    // Breath, deeper when winded.
    const tired = 1 - sim.player.stamina / 100; this.breath += dt * (1.5 + tired * 2.6);
    const b = Math.sin(this.breath) * (0.012 + tired * 0.02) * live * (1 - M.stride * 0.6); turnInWorld(this.spine[1], q.setFromAxisAngle(side, -b)); turnInWorld(this.neck, q.setFromAxisAngle(side, b * 0.8));
    this.fold(dt);
    const foe = aimTarget(sim), watch = foe && M.upright > 0.5 && live && !['attack', 'execute', 'deflect', 'hit', 'dodge'].includes(a.state.name);
    this.lookAt(watch ? { x: foe.pos.x, y: foe.pos.y + foe.height * 0.86, z: foe.pos.z } : null, dt);
  }

  /**
   * The clips were performed empty-handed, so out of a fight the arm that holds the sword is posed here: hanging and ready at a walk,
   * long and quiet beside him at a run, with the point trailing clear of his legs. The legs are never touched. The turn of the
   * wrist is shared with the forearm, as a real one is, and the wrist is never bent past `wrist`.
   */
  private carrySword(a: Actor, dt: number, yaw: number) {
    const M = this.motion, s = a.state.name, gait = M.gaitSpeed, fighting = M.ready * (1 - clamp((gait - 3.4) / 0.9, 0, 1));
    const calm = ['move', 'heal', 'interact', 'jump'].includes(s) && !(s === 'move' && !a.grounded) ? 1 - fighting : 0; this.low += (calm - this.low) * ease(12, dt);
    if (this.low < 0.01) return; this.root.updateMatrixWorld(true);
    const run = smoothstep(2, 4, gait), fast = smoothstep(4.6, 6.6, gait), chain = this.arms.Right, [arm, fore, hand] = chain, from = chain.map((o) => o.quaternion.clone());
    const mixed = (k: 'reach' | 'blade', out: Vector3) => { const [p, r, f] = [CARRY.walk[k], CARRY.run[k], CARRY.sprint[k]]; return out.set(...([0, 1, 2].map((i) => lerp(lerp(p[i], r[i], run), f[i], fast)) as [number, number, number])); };
    // Body frame: x to his left, y up, z the way he faces. Leaning into a turn takes the arm along.
    const S = arm.getWorldPosition(new Vector3()), E = fore.getWorldPosition(new Vector3()), H = hand.getWorldPosition(new Vector3()), swing = Math.cos(M.beat * Math.PI * 2) * lerp(CARRY.run.swing, CARRY.sprint.swing, fast);
    const to = mixed('reach', v); to.z += swing; to.normalize().applyAxisAngle(Y, yaw).multiplyScalar((S.distanceTo(E) + E.distanceTo(H)) * CARRY.extend).add(S); to.lerp(H, 1 - run);
    if (run > 0.01) reach(arm, fore, hand, to, w.set(-0.45, 0, -0.9).applyAxisAngle(Y, yaw));
    // Turn: the blade's side of the forearm first, then what is left at the wrist.
    const F = hand.getWorldPosition(H).sub(fore.getWorldPosition(E)).normalize(), D = mixed('blade', new Vector3()).normalize().applyAxisAngle(Y, yaw), B = new Vector3();
    const now = () => { this.root.updateMatrixWorld(true); return B.subVectors(this.weapon.hand.getWorldPosition(B).clone(), c.set(0, 0, -1).applyMatrix4(this.weapon.hand.matrixWorld)).normalize(); };
    const open = Math.acos(clamp(D.dot(F), -1, 1)), want = clamp(open, CARRY.wrist[0], CARRY.wrist[1]);
    if (want !== open) D.applyAxisAngle(w.crossVectors(F, D).normalize(), want - open);
    const flat = (p: Vector3) => p.clone().addScaledVector(F, -p.dot(F)).normalize(), b0 = flat(now()), d0 = flat(D), twist = Math.atan2(w.crossVectors(b0, d0).dot(F), b0.dot(d0));
    turnInWorld(fore, q.setFromAxisAngle(F, twist * 0.55)); turnInWorld(hand, q.setFromAxisAngle(F, twist * 0.45)); turnInWorld(hand, q.setFromUnitVectors(now(), D));
    chain.forEach((o, i) => o.quaternion.copy(from[i].slerp(o.quaternion, this.low)));
  }

  /** The free hand is never a flat board: it curls loosely, tighter as he runs harder. */
  private looseHand(dt: number) { const k = (this.motion.upright > 0.5 && this.hand < 0.3 ? 0.3 + 0.35 * this.motion.stride * smoothstep(2, 6, this.motion.gaitSpeed) : 0); this.curl += (k - this.curl) * ease(8, dt); if (this.curl > 0.01) for (const [b, r] of this.loose) b.quaternion.slerp(r, this.curl); }

  /** The hand without the sword: drinking, touching a stone, turning a winch. */
  private freeHand(a: Actor, dt: number, yaw: number) {
    const s = a.state, drink = s.name === 'heal', touch = s.name === 'interact' && s.variant !== 1; this.hand += ((drink ? (s.t > 0.15 && s.t < s.dur - 0.25 ? 1 : 0) : touch ? (s.t < s.dur - 0.2 ? 1 : 0) : 0) - this.hand) * ease(drink || touch ? 9 : 14, dt);
    if (this.hand < 0.01) return;
    const [u, e, h] = this.arms.Left, to = new Vector3(), f = v.set(Math.sin(yaw), 0, Math.cos(yaw)), l = w.set(Math.cos(yaw), 0, -Math.sin(yaw));
    if (s.name === 'interact' && s.variant === 2) { const t = s.t * 3.2; to.copy(this.root.position).addScaledVector(f, 0.42 + Math.cos(t) * 0.12).addScaledVector(l, 0.16); to.y += 1.05 + Math.sin(t) * 0.16; }
    else if (s.name === 'interact') { to.copy(this.root.position).addScaledVector(f, 0.55).addScaledVector(l, 0.1); to.y += 1.25; }
    else { this.head.getWorldPosition(to); to.addScaledVector(f, 0.2).addScaledVector(l, 0.05); to.y -= 0.02; }
    h.getWorldPosition(c); to.lerpVectors(c, to, this.hand); reach(u, e, h, to, c.copy(l).multiplyScalar(0.8).add({ x: 0, y: -0.8, z: 0 } as Vector3));
  }

  /** On a marked climb both hands take the lip and stay there while the body rises past them. */
  private holdLedge(a: Actor, yaw: number) {
    const s = a.state; if (s.name !== 'traverse' || !s.fired || s.reverse || s.link!.kind !== 'climb') return; const k = s.t / s.dur, on = smoothstep(0.1, 0.24, k) * (1 - smoothstep(0.52, 0.68, k)); if (on < 0.01) return;
    this.root.updateMatrixWorld(true); const d = s.travel! + 0.05;
    for (const side of ['Left', 'Right'] as const) {
      const [u, e, h] = this.arms[side], o = side === 'Left' ? 0.25 : -0.25, to = new Vector3(s.dirX! + Math.sin(yaw) * d + Math.cos(yaw) * o, s.link!.to.y + 0.06, s.dirZ! + Math.cos(yaw) * d - Math.sin(yaw) * o);
      h.getWorldPosition(c); to.lerpVectors(c, to, on); reach(u, e, h, to, w.set(Math.cos(yaw) * o * 3, -0.5, -Math.sin(yaw) * o * 3));
    }
  }

  get debug() { return this.motion.playing; }
}
