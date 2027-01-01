import { Group, Object3D, Quaternion, Vector3, type Material, type MeshStandardMaterial, type SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { FOOTING, GRIP } from '../../../config/heroMotion';
import { clamp, lerp, wrap } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Vec3 } from '../../../level/types';
import type { Actor } from '../../../sim/types';
import { meshesOf } from '../glb/model';
import { adoptMaterial, createUniforms } from '../material';
import { lightly } from '../../world/lighten';
import type { ActorView } from '../view';
import type { ClipAnimator } from './clipAnimator';
import { Pose, type ClipBank } from './clipBank';
import { reach, turnInWorld } from './ik';
import { Skirt } from './skirt';
import type { WeaponSocket } from './weaponSocket';

const v = new Vector3(), w = new Vector3(), c = new Vector3(), q = new Quaternion(), Y = new Vector3(0, 1, 0), EAST = new Vector3(1, 0, 0), SOUTH = new Vector3(0, 0, 1);
/** Rough body for keeping the blade out of him: from bone, to bone, radius in metres. */
const BODY: [string, string, number][] = [['Hips', 'Spine2', 0.14], ['Spine2', 'Neck', 0.11], ['LeftUpLeg', 'LeftLeg', 0.1], ['RightUpLeg', 'RightLeg', 0.1], ['LeftLeg', 'LeftFoot', 0.07], ['RightLeg', 'RightFoot', 0.07]];
const p0 = new Vector3(), p1 = new Vector3(), p2 = new Vector3(), away = new Vector3(), best = new Vector3();
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
interface Foot { up: Object3D; knee: Object3D; ankle: Object3D; toe: Object3D; locked: boolean; spent: boolean; hold: number; at: Vector3; /** Which way he faced when it was put down. */ yaw: number; rise: number; down: boolean; /** Progress of a small step taken to settle, or -1, where it set out from, and how long it is. */ step: number; from: Vector3; fromYaw: number; far: number; loose: boolean; /** How far the toe hangs below the ankle in this pose. */ tip: number; /** How far, and turned how much, it is drawn from where the clip has it. */ off: Vector3; turn: number; /** Moved over to clear the other foot. */ aside: Vector3; /** Where the toe was last drawn. */ seen: Vector3; seenYaw: number }

/**
 * A body with the Mixamo skeleton, driven by its own file's clips. Layers, each only adding to the one before:
 *   root     follows the physics capsule and nothing else;
 *   clips    the performance, with its own travel taken out (ClipAnimator);
 *   body     leaning, breathing, looking, giving way to blows, and what a subclass adds with an arm;
 *   contact  feet on the real ground and still while they bear weight, cloth, blade kept out of the body.
 * Geometry and textures are shared between bodies made from one file; the skeleton and the materials' light are each one's own.
 */
export abstract class NativeView implements ActorView {
  readonly root = new Group(); readonly worldParts = new Group(); readonly uniforms = createUniforms(0); readonly bladeGlow = { value: 0.9 };
  abstract readonly weapon: WeaponSocket; abstract readonly motion: ClipAnimator; abstract readonly tip: Vector3; abstract readonly base: Vector3;
  readonly animator: ActorView['animator'] = { jolt: (n, x = 0, z = 0) => { this.give.x += z * n * 3.2; this.give.y += -x * n * 3.2; } };
  dissolve = 0; shake = 0;
  abstract update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3, detail: boolean): void;
  protected figure = new Group(); protected body: Object3D; protected bones: Object3D[]; private own: MeshStandardMaterial[] = [];
  protected hips: Object3D; protected spine: Object3D[]; protected neck: Object3D; protected head: Object3D; protected arms: Record<'Left' | 'Right', Object3D[]>;
  private feet: Foot[]; protected skirt: Skirt; private drop = 0; private settled = false; private lookYaw = 0; private lookPitch = 0;
  /** Spring that lets the torso give way when struck: angle and speed about the side and forward axes. */
  private give = { x: 0, y: 0, ax: 0, ay: 0 };
  private restAnkle: number; private restToe: number;
  /** Fingers closed round what they hold. Several clips were performed with an open hand. */
  protected grip: [Object3D, Quaternion][]; private clear = new Vector3(); private trunk: [Object3D, Object3D, number][];

  constructor(model: { scene: Object3D; bank: ClipBank }, k: number, chains: string[][], fists: ('Left' | 'Right')[]) {
    this.body = clone(model.scene); this.body.updateMatrixWorld(true);
    const get = (n: string) => this.body.getObjectByName(`mixamorig${n}`)!;
    this.bones = model.bank.joints.map((n) => this.body.getObjectByName(n)!); this.hips = get('Hips'); this.spine = ['Spine', 'Spine1', 'Spine2'].map(get); this.neck = get('Neck'); this.head = get('Head');
    this.arms = { Left: ['Arm', 'ForeArm', 'Hand'].map((n) => get(`Left${n}`)), Right: ['Arm', 'ForeArm', 'Hand'].map((n) => get(`Right${n}`)) };
    this.feet = ['Left', 'Right'].map((s) => ({ up: get(`${s}UpLeg`), knee: get(`${s}Leg`), ankle: get(`${s}Foot`), toe: get(`${s}ToeBase`), locked: false, spent: false, hold: 0, at: new Vector3(), yaw: 0, rise: 0, down: true, step: -1, from: new Vector3(), fromYaw: 0, far: 0, loose: false, tip: 0, off: new Vector3(), turn: 0, aside: new Vector3(), seen: new Vector3(), seenYaw: 0 }));
    this.trunk = BODY.map(([a, b, r]) => [get(a), get(b), r]);
    this.restAnkle = this.feet[0].ankle.getWorldPosition(v).y * k; this.restToe = this.feet[0].toe.getWorldPosition(v).y * k;
    this.grip = fists.flatMap((side) => this.fist(side, model.bank));
    this.skirt = new Skirt(this.body, chains); this.figure.scale.setScalar(k); this.figure.add(this.body); this.root.add(this.figure);
  }

  protected fist(side: 'Left' | 'Right', bank: ClipBank) {
    const held = new Pose(bank.joints.length); bank.sample(GRIP.clip, GRIP.from, held, { mirror: side === 'Left' });
    return this.bones.flatMap((b, i) => (b.name.includes(`${side}Hand`) && !b.name.endsWith('Hand') ? [[b, new Quaternion().fromArray(held.q, i * 4)] as [Object3D, Quaternion]] : []));
  }

  protected adopt(o: Object3D, glow: { value: number }) {
    const swap = new Map<Material, MeshStandardMaterial>();
    for (const m of meshesOf(o)) { let n = swap.get(m.material as Material); if (!n) { n = adoptMaterial(m.material as MeshStandardMaterial, this.uniforms, glow, 0.35); swap.set(m.material as Material, n); this.own.push(n); } m.material = n; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; lightly(m); }
  }

  /** Darker or paler cloth and plate, so that no two of one body look like twins. */
  protected shade(tone: number) { if (tone !== 1) for (const m of this.own) m.color.multiplyScalar(tone); }

  /** Root and pose: where the rules say the body is, in the shape the clips say. Returns its facing. */
  protected place(a: Actor, dt: number, alpha: number) {
    const x = lerp(a.prev.x, a.pos.x, alpha), y = lerp(a.prev.y, a.pos.y, alpha), z = lerp(a.prev.z, a.pos.z, alpha), yaw = a.prevYaw + wrap(a.yaw - a.prevYaw) * alpha;
    this.root.position.set(x, y - (a.grounded ? 0.03 : 0), z); this.root.rotation.y = yaw;
    if (this.shake > 0.001) { this.root.position.x += (Math.random() - 0.5) * this.shake; this.root.position.z += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-16 * dt); }
    const p = this.motion.shown; this.bones.forEach((b, i) => b.quaternion.fromArray(p.q, i * 4)); this.hips.position.fromArray(p.h);
    this.grip.forEach(([b, r]) => b.quaternion.copy(r)); return yaw;
  }

  /** A struck body folds and comes back. */
  protected fold(dt: number) {
    const g = this.give, h = Math.min(dt, 0.04); g.x += (-190 * g.ax - 17 * g.x) * h; g.ax += g.x * h; g.y += (-190 * g.ay - 17 * g.y) * h; g.ay += g.y * h;
    if (Math.abs(g.ax) + Math.abs(g.ay) > 1e-3) { turnInWorld(this.spine[1], q.setFromAxisAngle(EAST, clamp(g.ax, -0.5, 0.5))); turnInWorld(this.spine[2], q.setFromAxisAngle(SOUTH, clamp(g.ay, -0.5, 0.5))); }
  }

  /** Turns neck and head towards a point, or back to the clip's own look when there is none. */
  protected lookAt(at: Vec3 | null, dt: number) {
    const side = new Vector3(), front = new Vector3();
    let ty = 0, tp = 0;
    if (at) {
      this.head.getWorldPosition(w); const dx = at.x - w.x, dz = at.z - w.z; front.set(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(q)); const now = Math.atan2(front.x, front.z);
      ty = clamp(wrap(Math.atan2(dx, dz) - now), -0.9, 0.9); tp = clamp(Math.atan2(w.y - at.y, Math.hypot(dx, dz)) - Math.asin(-front.y), -0.35, 0.35);
    }
    this.lookYaw += (ty - this.lookYaw) * ease(9, dt); this.lookPitch += (tp - this.lookPitch) * ease(9, dt);
    if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) > 0.003) for (const [o, k] of [[this.neck, 0.4], [this.head, 0.5]] as const) { turnInWorld(o, q.setFromAxisAngle(Y, this.lookYaw * k)); side.set(1, 0, 0).applyQuaternion(this.head.getWorldQuaternion(q)).setY(0).normalize(); turnInWorld(o, q.setFromAxisAngle(side, this.lookPitch * k)); }
  }

  /**
   * Feet: matched to the ground speed, set on stairs and slopes, and held still in the world while they carry him, where they stand and
   * which way they point. When he stops or turns on the spot, a foot out of place is picked up and put down again; it does not slide.
   */
  protected stand(a: Actor, sim: Simulation, dt: number, adt: number, yaw: number) {
    const M = this.motion, onGround = a.grounded && (a.state.name !== 'traverse' || !a.state.fired), s = a.state.name, still = ['knockdown', 'arise', 'dead', 'execute', 'broken', 'executed', 'rise', 'dormant'].includes(s) || (s === 'dodge' && a.state.variant === 0);
    const v0 = Math.hypot(a.vx, a.vz), move = v0 > 0.2 ? Math.atan2(a.vx, a.vz) : yaw, fx = Math.sin(move), fz = Math.cos(move), K = this.figure.scale.x, lift = M.rise, rest = onGround && !still && v0 < 0.25 && M.playing.act === 'move' && M.stride < 0.5; let low = 0, sink = 0;
    if (lift > 1e-3) { this.hips.position.y += lift / K; this.root.updateMatrixWorld(true); }
    const goals = this.feet.map((f, i) => {
      const g = f.ankle.getWorldPosition(new Vector3()), hip = f.up.getWorldPosition(c); const toe = f.toe.getWorldPosition(w); let ox = toe.x - g.x, oz = toe.z - g.z; f.tip = g.y - toe.y; g.y -= lift;
      if (M.stride > 0.01) { const d = ((g.x - hip.x) * fx + (g.z - hip.z) * fz) * (M.strideScale - 1) * M.stride; g.x += fx * d; g.z += fz * d; } // longer or shorter from its own hip
      const bears = onGround && !!(M.plant & (1 << i)), other = this.feet[1 - i]; let up = 0;
      if (bears && !f.down && M.stride > 0.5) this.animator.onStep?.(i === 0, M.gaitSpeed); f.down = bears;
      if (rest) {
        if (!this.settled) { f.at.copy(f.seen); f.yaw = f.seenYaw; f.step = -1; f.loose = !f.locked; }
        const far = Math.hypot(f.at.x - g.x - ox, f.at.z - g.z - oz), off = Math.abs(wrap(yaw - f.yaw));
        if (far > 1) { f.at.set(g.x + ox, 0, g.z + oz); f.yaw = yaw; f.step = -1; }
        else if (f.step < 0 && other.step < 0 && (far > FOOTING.far || off > FOOTING.twist || f.loose) && far + off * 0.2 >= Math.hypot(other.at.x - other.seen.x, other.at.z - other.seen.z)) { f.step = 0; f.from.copy(f.at); f.fromYaw = f.yaw; f.far = far; f.loose = false; }
        if (f.step >= 0) { f.step = Math.min(1, f.step + adt / FOOTING.time); const u = f.step * f.step * (3 - 2 * f.step); f.at.set(lerp(f.from.x, g.x + ox, u), 0, lerp(f.from.z, g.z + oz, u)); f.yaw = f.fromYaw + wrap(yaw - f.fromYaw) * u; up = Math.sin(f.step * Math.PI) * (FOOTING.lift + f.far * 0.12); if (f.step >= 1) f.step = -1; }
        f.locked = true; f.spent = false; f.hold = 1; f.off.set(f.at.x - g.x - ox, 0, f.at.z - g.z - oz); f.turn = wrap(f.yaw - yaw);
      } else {
        f.step = -1;
        if (!bears) f.spent = f.locked = false;
        else if (!f.locked && !f.spent && !still) { f.locked = true; f.at.set(g.x + ox + f.off.x, 0, g.z + oz + f.off.z); f.yaw = yaw + f.turn; } // held where it is drawn, so taking hold never shows
        if (f.locked) { f.off.set(f.at.x - ox - g.x, 0, f.at.z - oz - g.z); f.turn = wrap(f.yaw - yaw); }
        // Past a natural stretch the foot lets go and is carried, rather than tearing the leg. What it was held back by fades while it swings.
        if (f.locked && f.off.length() > (M.stride > 0.5 ? 0.34 : 0.36)) { f.locked = false; f.spent = true; }
        if (!f.locked) { const k = Math.exp(-(bears ? 8 : 12) * adt); f.off.multiplyScalar(k); f.turn *= k; }
        f.hold += ((f.locked ? 1 : 0) - f.hold) * ease(f.locked ? 26 : 11, adt);
      }
      // It keeps pointing the way it was put down while the body turns above it.
      const spin = clamp(f.turn, -0.7, 0.7); if (Math.abs(spin) > 1e-3) { const C = Math.cos(spin), S = Math.sin(spin), x = ox * C + oz * S; oz = oz * C - ox * S; ox = x; turnInWorld(f.ankle, q.setFromAxisAngle(Y, spin)); }
      g.x += f.off.x; g.z += f.off.z; if (f.locked) { g.x = f.at.x - ox; g.z = f.at.z - oz; } f.seen.set(g.x + ox, 0, g.z + oz); f.seenYaw = yaw + spin;
      const floor = onGround ? sim.physics.groundBelow({ x: g.x, y: a.pos.y + 0.5, z: g.z }, 1) ?? a.pos.y : a.pos.y;
      f.rise += ((onGround ? clamp(floor - a.pos.y + 0.03, -0.3, 0.35) : 0) - f.rise) * ease(18, dt); low = Math.min(low, f.rise); g.y += f.rise + up;
      // A planted foot further off than the leg is long brings the hips down a little, as it would a person's.
      if (bears && onGround && !still) { const L = (f.up.getWorldPosition(c).distanceTo(f.knee.getWorldPosition(p0)) + p0.distanceTo(f.ankle.getWorldPosition(p1))) * FOOTING.straight, flat = Math.hypot(g.x - c.x, g.z - c.z); sink = Math.max(sink, c.y - g.y - Math.sqrt(Math.max(0.01, L * L - flat * flat))); }
      return g;
    });
    this.part(goals, still ? 0 : adt);
    this.settled = rest; this.drop += (low - clamp(sink + low, 0, FOOTING.sink) - this.drop) * ease(16, dt);
    if (Math.abs(this.drop) > 1e-3) { this.hips.position.y += this.drop / K; this.root.updateMatrixWorld(true); }
    const k = still ? 0 : onGround ? 1 : 0;
    this.feet.forEach((f, i) => { const g = goals[i]; if (k) { // Never let a sole sink below the floor it was given.
      g.y = Math.max(g.y, a.pos.y - 0.03 + f.rise + Math.max(this.restAnkle * 0.62, this.restToe + f.tip - 0.012)); reach(f.up, f.knee, f.ankle, g); } });
  }

  /** One boot never goes through the other: the foot in the air gives way to the one on the ground. */
  private part(goals: Vector3[], dt: number) {
    const [l, r] = this.feet, toe = (i: number, o: Vector3) => o.subVectors(this.feet[i].seen, goals[i]).setY(0); let near = 9; toe(0, p0); toe(1, p1); best.set(0, 0, 0);
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { c.copy(goals[0]).addScaledVector(p0, i / 4).sub(p2.copy(goals[1]).addScaledVector(p1, j / 4)); const h = Math.abs(c.y); c.y = 0; const d = Math.hypot(c.x, c.z, h * 0.6); if (d < near) { near = d; best.copy(c); } }
    const mine = l.hold <= r.hold ? 0 : 1; if (near < FOOTING.apart && best.lengthSq() > 1e-6) best.normalize().multiplyScalar((FOOTING.apart - near) * (mine ? -1 : 1)); else best.set(0, 0, 0);
    for (const i of [0, 1]) { const f = this.feet[i]; f.aside.lerp(i === mine ? best : p2.set(0, 0, 0), ease(24, dt)); goals[i].add(f.aside); f.seen.add(f.aside); }
  }

  /**
   * Turns the wrist a little when the blade would pass through his legs or trunk. It stays out of the way while a blow is
   * landing, because there the blade has to be exactly where the hit test says it is.
   */
  protected keepClear(a: Actor, dt: number, yaw: number) {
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

  /** Where each foot is and how far its sole is off the ground beneath it, for the shadow it casts by contact. */
  soles() { return this.feet.map((f) => { f.ankle.getWorldPosition(v); f.toe.getWorldPosition(w); return { x: (v.x + w.x) / 2, z: (v.z + w.z) / 2, ground: this.root.position.y + f.rise, rise: Math.max(0, Math.min(v.y - this.restAnkle, w.y - 0.03) - this.root.position.y - f.rise) }; }); }
  private shadowed = true;
  setShadow(on: boolean) { if (on === this.shadowed) return; this.shadowed = on; for (const m of meshesOf(this.root)) m.castShadow = on; }
  resetCloth() { this.skirt.reset(); for (const f of this.feet) { f.locked = f.spent = false; f.hold = 0; f.step = -1; f.off.set(0, 0, 0); f.turn = 0; } this.settled = false; }
  dispose() { this.root.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); this.own.forEach((m) => m.dispose()); this.root.removeFromParent(); }
}
