import { Quaternion, Vector3 } from 'three';
import { CARRY, HERO } from '../../../config/heroMotion';
import { WEAPONS } from '../../../config/weapons';
import { clamp, lerp, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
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
  private lean = 0; private roll = 0; private lastV = 0; private lastYaw = 0; private breath = 0; private hand = 0; private low = 1;

  constructor(model: HeroModel) {
    super(model, HERO.height / HERO.modelHeight, COAT, ['Right']);
    this.adopt(this.body, { value: 0 });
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
    this.freeHand(a, adt, yaw);
    this.carrySword(a, adt, yaw);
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
    const foe = sim.player.lockId !== null ? sim.actor(sim.player.lockId) : undefined, watch = foe && M.upright > 0.5 && live && !['attack', 'execute', 'deflect', 'hit', 'dodge'].includes(a.state.name);
    this.lookAt(watch ? { x: foe.pos.x, y: foe.pos.y + foe.height * 0.86, z: foe.pos.z } : null, dt);
  }

  /** Out of a fight the clips do not know he holds a sword, so the wrist lets it hang: tip down at rest, trailing when he runs. */
  private carrySword(a: Actor, dt: number, yaw: number) {
    const s = a.state.name, calm = ['move', 'heal', 'interact', 'jump'].includes(s) ? 1 - Math.max(this.motion.ready * (1 - clamp((this.motion.gaitSpeed - 4.4) / 1.2, 0, 1)), 0) : 0; this.low += (calm - this.low) * ease(12, dt);
    if (this.low < 0.01) return; this.root.updateMatrixWorld(true);
    const hand = this.arms.Right[2], run = clamp((this.motion.gaitSpeed - 2) / 2, 0, 1), [r0, r1] = [CARRY.still, CARRY.run], d = v.set(lerp(r0[0], r1[0], run), lerp(r0[1], r1[1], run), lerp(r0[2], r1[2], run)).normalize().applyAxisAngle(Y, yaw);
    w.subVectors(this.weapon.hand.getWorldPosition(w).clone(), c.set(0, 0, -1).applyMatrix4(this.weapon.hand.matrixWorld)).normalize();
    q.setFromUnitVectors(w, d); const angle = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)); turnInWorld(hand, new Quaternion().slerp(q, this.low * Math.min(1, CARRY.most / Math.max(angle, 1e-3))));
  }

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

  get debug() { return this.motion.playing; }
}
