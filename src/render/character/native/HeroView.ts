import { Group, Object3D, Quaternion, Vector3, type Material, type MeshStandardMaterial, type SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { CARRY, GRIP, HERO } from '../../../config/heroMotion';
import { WEAPONS } from '../../../config/weapons';
import { clamp, lerp, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Actor } from '../../../sim/types';
import { meshesOf } from '../glb/model';
import { adoptMaterial, createUniforms } from '../material';
import type { ActorView } from '../view';
import { Pose } from './clipBank';
import { HeroAnimator } from './heroAnimator';
import { weaponFor, type HeroModel } from './heroModel';
import { reach, turnInWorld } from './ik';
import { Skirt } from './skirt';
import { WeaponSocket } from './weaponSocket';

const v = new Vector3(), w = new Vector3(), c = new Vector3(), q = new Quaternion(), Y = new Vector3(0, 1, 0), EAST = new Vector3(1, 0, 0), SOUTH = new Vector3(0, 0, 1);
/** Rough body for keeping the blade out of him: from bone, to bone, radius in metres. */
const BODY: [string, string, number][] = [['Hips', 'Spine2', 0.14], ['Spine2', 'Neck', 0.11], ['LeftUpLeg', 'LeftLeg', 0.1], ['RightUpLeg', 'RightLeg', 0.1], ['LeftLeg', 'LeftFoot', 0.07], ['RightLeg', 'RightFoot', 0.07]];
const p0 = new Vector3(), p1 = new Vector3(), p2 = new Vector3(), away = new Vector3(), best = new Vector3();
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
interface Foot { up: Object3D; knee: Object3D; ankle: Object3D; toe: Object3D; locked: boolean; spent: boolean; hold: number; at: Vector3; rise: number; down: boolean }

/**
 * The official Ade. Four layers, each only adding to the one before:
 *   root     follows the physics capsule and nothing else;
 *   clips    the performance, with its own travel taken out (HeroAnimator);
 *   body     breathing, leaning into turns, looking at the foe, giving way to blows, free hand;
 *   contact  feet on the real ground and still while they bear weight, coat, sword.
 */
export class HeroView implements ActorView {
  readonly root = new Group(); readonly worldParts = new Group(); readonly uniforms = createUniforms(0); readonly bladeGlow = { value: 0.9 };
  readonly weapon: WeaponSocket; readonly motion: HeroAnimator; readonly tip: Vector3; readonly base: Vector3;
  readonly animator: ActorView['animator'] = { jolt: (n, x = 0, z = 0) => { this.give.x += z * n * 3.2; this.give.y += -x * n * 3.2; } };
  dissolve = 0; shake = 0;
  private figure = new Group(); private body: Object3D; private bones: Object3D[]; private own: MeshStandardMaterial[] = [];
  private hips: Object3D; private spine: Object3D[]; private neck: Object3D; private head: Object3D; private arms: Record<'Left' | 'Right', Object3D[]>;
  private feet: Foot[]; private skirt: Skirt; private drop = 0; private lean = 0; private roll = 0; private lastV = 0; private lastYaw = 0; private lookYaw = 0; private lookPitch = 0; private breath = 0; private hand = 0;
  /** Spring that lets the torso give way when struck: angle and speed about the side and forward axes. */
  private give = { x: 0, y: 0, ax: 0, ay: 0 };
  private restAnkle: number;
  /** Fingers closed round the hilt. Several clips were performed with an open hand. */
  private grip: [Object3D, Quaternion][]; private low = 1; private clear = new Vector3(); private trunk: [Object3D, Object3D, number][];

  constructor(model: HeroModel) {
    const k = HERO.height / HERO.modelHeight; this.body = clone(model.scene); this.body.updateMatrixWorld(true);
    const get = (n: string) => this.body.getObjectByName(`mixamorig${n}`)!;
    this.bones = model.bank.joints.map((n) => this.body.getObjectByName(n)!); this.hips = get('Hips'); this.spine = ['Spine', 'Spine1', 'Spine2'].map(get); this.neck = get('Neck'); this.head = get('Head');
    this.arms = { Left: ['Arm', 'ForeArm', 'Hand'].map((n) => get(`Left${n}`)), Right: ['Arm', 'ForeArm', 'Hand'].map((n) => get(`Right${n}`)) };
    this.feet = ['Left', 'Right'].map((s) => ({ up: get(`${s}UpLeg`), knee: get(`${s}Leg`), ankle: get(`${s}Foot`), toe: get(`${s}ToeBase`), locked: false, spent: false, hold: 0, at: new Vector3(), rise: 0, down: true }));
    this.trunk = BODY.map(([a, b, r]) => [get(a), get(b), r]);
    this.restAnkle = this.feet[0].ankle.getWorldPosition(v).y * k;
    const held = new Pose(model.bank.joints.length); model.bank.sample(GRIP.clip, GRIP.from, held);
    this.grip = this.bones.flatMap((b, i) => (/RightHand./.test(b.name) ? [[b, new Quaternion().fromArray(held.q, i * 4)] as [Object3D, Quaternion]] : []));
    this.adopt(this.body, { value: 0 });
    this.weapon = new WeaponSocket(this.body, model.weapons, (o) => this.adopt(o, this.bladeGlow)); this.weapon.equip(weaponFor(model, 'oathkeeper')); this.tip = this.weapon.tip; this.base = this.weapon.base;
    this.skirt = new Skirt(this.body); this.motion = new HeroAnimator(model.bank);
    this.figure.scale.setScalar(k); this.figure.add(this.body); this.root.add(this.figure);
  }

  private adopt(o: Object3D, glow: { value: number }) {
    const swap = new Map<Material, MeshStandardMaterial>();
    for (const m of meshesOf(o)) { let n = swap.get(m.material as Material); if (!n) { n = adoptMaterial(m.material as MeshStandardMaterial, this.uniforms, glow, 0.35); swap.set(m.material as Material, n); this.own.push(n); } m.material = n; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  }

  update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3) {
    const x = lerp(a.prev.x, a.pos.x, alpha), y = lerp(a.prev.y, a.pos.y, alpha), z = lerp(a.prev.z, a.pos.z, alpha), yaw = a.prevYaw + wrap(a.yaw - a.prevYaw) * alpha, adt = sim.frozen ? 0 : dt, M = this.motion;
    M.update(a, sim, adt, sim.frozen ? 1 / 60 : alpha / 60);
    this.root.position.set(x, y - (a.grounded ? 0.03 : 0), z); this.root.rotation.y = yaw;
    if (this.shake > 0.001) { this.root.position.x += (Math.random() - 0.5) * this.shake; this.root.position.z += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-16 * dt); }

    const p = M.shown; this.bones.forEach((b, i) => b.quaternion.fromArray(p.q, i * 4)); this.hips.position.fromArray(p.h);
    this.grip.forEach(([b, r]) => b.quaternion.copy(r));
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
    const M = this.motion, live = a.state.name !== 'dead' ? 1 : 0, side = v.set(Math.cos(yaw), 0, -Math.sin(yaw)).clone(), front = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    // Breath, deeper when winded.
    const tired = 1 - sim.player.stamina / 100; this.breath += dt * (1.5 + tired * 2.6);
    const b = Math.sin(this.breath) * (0.012 + tired * 0.02) * live * (1 - M.stride * 0.6); turnInWorld(this.spine[1], q.setFromAxisAngle(side, -b)); turnInWorld(this.neck, q.setFromAxisAngle(side, b * 0.8));
    // Give: a struck body folds and comes back.
    const g = this.give, h = Math.min(dt, 0.04); g.x += (-190 * g.ax - 17 * g.x) * h; g.ax += g.x * h; g.y += (-190 * g.ay - 17 * g.y) * h; g.ay += g.y * h;
    if (Math.abs(g.ax) + Math.abs(g.ay) > 1e-3) { turnInWorld(this.spine[1], q.setFromAxisAngle(EAST, clamp(g.ax, -0.5, 0.5))); turnInWorld(this.spine[2], q.setFromAxisAngle(SOUTH, clamp(g.ay, -0.5, 0.5))); }
    // Eyes on the foe, or a little into the turn.
    const foe = sim.player.lockId !== null ? sim.actor(sim.player.lockId) : undefined, watch = foe && M.upright > 0.5 && live && !['attack', 'execute', 'deflect', 'hit', 'dodge'].includes(a.state.name);
    let ty = 0, tp = 0;
    if (foe && watch) {
      this.head.getWorldPosition(w); const dx = foe.pos.x - w.x, dz = foe.pos.z - w.z; front.set(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(q)); const now = Math.atan2(front.x, front.z);
      ty = clamp(wrap(Math.atan2(dx, dz) - now), -0.9, 0.9); tp = clamp(Math.atan2(w.y - (foe.pos.y + foe.height * 0.86), Math.hypot(dx, dz)) - Math.asin(-front.y), -0.35, 0.35);
    }
    this.lookYaw += (ty - this.lookYaw) * ease(9, dt); this.lookPitch += (tp - this.lookPitch) * ease(9, dt);
    if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) > 0.003) for (const [o, k] of [[this.neck, 0.4], [this.head, 0.5]] as const) { turnInWorld(o, q.setFromAxisAngle(Y, this.lookYaw * k)); side.set(1, 0, 0).applyQuaternion(this.head.getWorldQuaternion(q)).setY(0).normalize(); turnInWorld(o, q.setFromAxisAngle(side, this.lookPitch * k)); }
  }

  /** Feet: matched to the ground speed, set on stairs and slopes, and held still in the world while they carry him. */
  private stand(a: Actor, sim: Simulation, dt: number, adt: number, yaw: number) {
    const M = this.motion, onGround = a.grounded && a.state.name !== 'traverse', centre = this.hips.getWorldPosition(c), s = a.state.name, still = ['knockdown', 'arise', 'dead', 'execute'].includes(s) || (s === 'dodge' && a.state.variant === 0);
    const dir = yaw + (M.legTurn || 0), move = Math.hypot(a.vx, a.vz) > 0.2 ? Math.atan2(a.vx, a.vz) : dir, fx = Math.sin(move), fz = Math.cos(move), T = Math.cos(M.legTurn), S = Math.sin(M.legTurn); let low = 0;
    const goals = this.feet.map((f, i) => {
      const g = f.ankle.getWorldPosition(new Vector3()), toe = f.toe.getWorldPosition(w), ox = toe.x - g.x, oz = toe.z - g.z;
      if (M.stride > 0.01) {
        let rx = g.x - centre.x, rz = g.z - centre.z; const tx = rx * T + rz * S, tz = rz * T - rx * S; rx = tx; rz = tz;
        const along = rx * fx + rz * fz, d = along * (M.strideScale - 1); rx += fx * d; rz += fz * d;
        g.x += (centre.x + rx - g.x) * M.stride; g.z += (centre.z + rz - g.z) * M.stride;
      }
      const bears = !!(M.plant & (1 << i)) && onGround;
      if (bears && !f.down && M.stride > 0.5) this.animator.onStep?.(i === 0, M.gaitSpeed); f.down = bears;
      if (!bears) f.spent = f.locked = false;
      else if (!f.locked && !f.spent && !still) { f.locked = true; f.at.set(g.x + ox, 0, g.z + oz); }
      // Past a natural stretch the foot lets go and is carried, rather than tearing the leg.
      if (f.locked && Math.hypot(f.at.x - ox - g.x, f.at.z - oz - g.z) > (M.stride > 0.5 ? 0.24 : 0.36)) { f.locked = false; f.spent = true; }
      f.hold += ((f.locked ? 1 : 0) - f.hold) * ease(f.locked ? 26 : 11, adt); g.x += (f.at.x - ox - g.x) * f.hold; g.z += (f.at.z - oz - g.z) * f.hold;
      const floor = onGround ? sim.physics.groundBelow({ x: g.x, y: a.pos.y + 0.5, z: g.z }, 1) ?? a.pos.y : a.pos.y;
      f.rise += ((onGround ? clamp(floor - a.pos.y + 0.03, -0.3, 0.35) : 0) - f.rise) * ease(18, dt); low = Math.min(low, f.rise); g.y += f.rise; return g;
    });
    this.drop += (low - this.drop) * ease(12, dt);
    if (Math.abs(this.drop) > 1e-3) { this.hips.position.y += this.drop / this.figure.scale.x; this.root.updateMatrixWorld(true); }
    const k = still ? 0 : onGround ? 1 : 0;
    this.feet.forEach((f, i) => { const g = goals[i]; if (k) { // Never let a sole sink below the floor it was given.
      g.y = Math.max(g.y, a.pos.y - 0.03 + f.rise + this.restAnkle * 0.62); reach(f.up, f.knee, f.ankle, g); } });
  }

  /** Out of a fight the clips do not know he holds a sword, so the wrist lets it hang: tip down at rest, trailing when he runs. */
  private carrySword(a: Actor, dt: number, yaw: number) {
    const s = a.state.name, calm = ['move', 'heal', 'interact', 'jump'].includes(s) ? 1 - Math.max(this.motion.ready * (1 - clamp((this.motion.gaitSpeed - 4.4) / 1.2, 0, 1)), 0) : 0; this.low += (calm - this.low) * ease(12, dt);
    if (this.low < 0.01) return; this.root.updateMatrixWorld(true);
    const hand = this.arms.Right[2], run = clamp((this.motion.gaitSpeed - 2) / 2, 0, 1), [r0, r1] = [CARRY.still, CARRY.run], d = v.set(lerp(r0[0], r1[0], run), lerp(r0[1], r1[1], run), lerp(r0[2], r1[2], run)).normalize().applyAxisAngle(Y, yaw);
    w.subVectors(this.weapon.hand.getWorldPosition(w).clone(), c.set(0, 0, -1).applyMatrix4(this.weapon.hand.matrixWorld)).normalize();
    q.setFromUnitVectors(w, d); const angle = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)); turnInWorld(hand, new Quaternion().slerp(q, this.low * Math.min(1, CARRY.most / Math.max(angle, 1e-3))));
  }

  /**
   * Turns the wrist a little when the blade would pass through his legs or trunk. It stays out of the way while a blow is
   * landing, because there the blade has to be exactly where the hit test says it is.
   */
  private keepClear(a: Actor, dt: number, yaw: number) {
    const s = a.state, busy = s.name === 'execute' || s.name === 'dead' || (s.name === 'attack' && s.t < s.attack!.windup + s.attack!.active + 0.06), k = this.clear, hand = this.arms.Right[2];
    k.multiplyScalar(Math.exp(-(busy ? 30 : 3) * dt)); const apply = () => { const n = k.length(); if (n > 1e-3) { turnInWorld(hand, q.setFromAxisAngle(away.copy(k).divideScalar(n).applyAxisAngle(Y, yaw), n)); this.root.updateMatrixWorld(true); } };
    apply(); if (busy || dt <= 0) return;
    for (let pass = 0; pass < 3; pass++) {
      this.weapon.measure(); this.weapon.hand.getWorldPosition(w); let deep = 0, arm = 1;
      for (const [from, to, r] of this.trunk) {
        p0.setFromMatrixPosition(from.matrixWorld); p1.setFromMatrixPosition(to.matrixWorld).sub(p0);
        for (let i = 0; i <= 8; i++) { p2.lerpVectors(this.weapon.base, this.weapon.tip, i / 8); const u = clamp(away.subVectors(p2, p0).dot(p1) / p1.lengthSq(), 0, 1); away.copy(p2).sub(p0).addScaledVector(p1, -u); const d = r - away.length(); if (d > deep) { deep = d; best.copy(away).normalize(); arm = p2.distanceTo(w); } }
      }
      if (deep < 0.004) return;
      c.subVectors(this.weapon.tip, this.weapon.base).normalize(); away.crossVectors(c, best); if (away.lengthSq() < 1e-4) return;
      const step = away.normalize().multiplyScalar(Math.min(deep / arm, 0.12)); turnInWorld(hand, q.setFromAxisAngle(p2.copy(step).normalize(), step.length())); this.root.updateMatrixWorld(true);
      k.add(step.applyAxisAngle(Y, -yaw)); if (k.length() > 0.9) k.setLength(0.9);
    }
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

  /** Where each foot is and how far its sole is off the ground beneath it, for the shadow it casts by contact. */
  soles() { return this.feet.map((f) => { f.ankle.getWorldPosition(v); f.toe.getWorldPosition(w); return { x: (v.x + w.x) / 2, z: (v.z + w.z) / 2, ground: this.root.position.y + f.rise, rise: Math.max(0, Math.min(v.y - this.restAnkle, w.y - 0.03) - this.root.position.y - f.rise) }; }); }
  get debug() { return this.motion.playing; }
  private shadowed = true;
  setShadow(on: boolean) { if (on === this.shadowed) return; this.shadowed = on; for (const m of meshesOf(this.root)) m.castShadow = on; }
  resetCloth() { this.skirt.reset(); for (const f of this.feet) { f.locked = f.spent = false; f.hold = 0; } }
  dispose() { this.root.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); this.own.forEach((m) => m.dispose()); this.root.removeFromParent(); }
}
