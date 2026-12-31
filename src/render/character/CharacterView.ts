import { Group, Matrix4, Mesh, Object3D, Quaternion, SkinnedMesh, Vector3, type BufferGeometry, type Material, type MeshStandardMaterial } from 'three';
import type { Simulation } from '../../sim/simulation';
import { lerp, wrap } from '../../sim/math';
import type { Actor } from '../../sim/types';
import { CH, type Pose } from './pose';
import { Animator } from './animator';
import { buildBody, createSkeleton } from './bodyMesh';
import type { Kind } from './clips';
import { Cloth, type BodySphere } from './cloth';
import { ClipPlayer } from './glb/clipPlayer';
import { Driver } from './glb/driver';
import { instantiate, meshesOf, modelFor, type LoadedModel } from './glb/model';
import { adoptMaterial, characterMaterial, createUniforms, type CharacterUniforms } from './material';
import { createOutfit, type ClothSpec, type Outfit } from './outfits';
import type { ActorView } from './view';
import { BONE_INDEX, BONES, DIM, newRig, solve, type BoneName, type Dim, type Rig } from './skeleton';

interface Kit { outfit: Outfit; body: BufferGeometry }
const kits = new Map<Kind, Kit>();
/** The built-in body: a stand-in for any character whose model file is missing. */
export function characterKit(kind: Kind): Kit {
  let k = kits.get(kind);
  if (!k) { const outfit = createOutfit(kind); k = { outfit, body: buildBody(outfit.body) }; kits.set(kind, k); }
  return k;
}

const BODY_SPHERES: [BoneName, number, number][] = [['hips', 0.02, 0.17], ['chest', 0.02, 0.17], ['chest', 0.16, 0.18], ['legL', -0.15, 0.125], ['legR', -0.15, 0.125], ['legL', -0.32, 0.105], ['legR', -0.32, 0.105], ['shinL', -0.14, 0.09], ['shinR', -0.14, 0.09]];
const tmp = new Vector3(), one = new Vector3(1, 1, 1);
const qa = new Quaternion(), qb = new Quaternion(), one2 = new Vector3();
/** Shield axes in the chest's frame: long side up, face forward and a little to the left. */
const SHIELD = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0.45, 0, 0.893), new Vector3(0.893, 0, -0.45), new Vector3(0, 1, 0)));
const FACE = ['blink', 'fierce', 'shout'] as const;

/** What a view shows: an imported model, or the built-in body. Everything above this line of the file stays the same for both. */
interface Shape { blade: [number, number]; cloth: ClothSpec[]; bulk: number; update(rig: Rig, pose: Pose, dt: number, world: Matrix4): void; face(blink: number, fierce: number, shout: number): void; reset(): void; dispose(): void }

/** Draws one actor. Reads the simulation, never writes to it. */
export class CharacterView implements ActorView {
  readonly root = new Group();
  readonly worldParts = new Group();
  readonly uniforms: CharacterUniforms;
  readonly animator: Animator;
  readonly tip = new Vector3(); readonly base = new Vector3();
  readonly dim: Dim;
  /** Light in the blade's ancestral vein. The game raises it when Ade's spirit does. */
  readonly bladeGlow = { value: 0 };
  private rig = newRig(); private mats = BONES.map(() => new Matrix4());
  private cloth: Cloth[] = [];
  private spheres: BodySphere[];
  private weapon!: Object3D;
  private footY = [0, 0]; private drop = 0;
  private shape: Shape;
  private motion: ClipPlayer;
  private blinkT = 1 + Math.random() * 4; private fierce = 0; private shout = 0;
  dissolve = 0;
  shake = 0;

  constructor(readonly kind: Kind, readonly scale: number) {
    const model = modelFor(kind);
    this.uniforms = createUniforms(model?.spec.glow ?? characterKit(kind).outfit.glow);
    this.dim = model?.rest.dim ?? DIM;
    this.shape = model ? this.imported(model) : this.builtIn();
    for (const c of this.shape.cloth) { const cl = new Cloth(c, this.uniforms, scale); this.cloth.push(cl); this.worldParts.add(cl.mesh); }
    this.spheres = BODY_SPHERES.map(() => ({ x: 0, y: 0, z: 0, r: 0 }));
    this.root.scale.setScalar(scale);
    this.animator = new Animator(kind);
    this.motion = new ClipPlayer(kind, this.dim);
  }

  private imported(m: LoadedModel): Shape {
    const { root, weapon, offhand } = instantiate(m), { spec, rest } = m, u = this.uniforms, own: MeshStandardMaterial[] = [], swap = new Map<Material, MeshStandardMaterial>();
    this.bladeGlow.value = spec.bladeGlow ?? 0;
    const adopt = (o: Object3D, glow: { value: number }) => { for (const x of meshesOf(o)) { let n = swap.get(x.material as Material); if (!n) { n = adoptMaterial(x.material as MeshStandardMaterial, u, glow); swap.set(x.material as Material, n); own.push(n); } x.material = n; x.castShadow = x.receiveShadow = true; x.frustumCulled = false; } };
    adopt(root, u.uCrack); adopt(weapon, this.bladeGlow); if (offhand) adopt(offhand, u.uCrack);
    const driver = new Driver(root, rest), hold = (o: Object3D, S: 'L' | 'R', at?: [number, number, number], turn?: [number, number, number]) => {
      // The weapon is its own object under the real hand bone. Its place there is worked out from the closed fist.
      const socket = new Object3D(), bone = rest.joints.get(`hand${S}`)!.name, h = BONE_INDEX[`hand${S}`], real = root.getObjectByName(bone)!;
      const frame = new Matrix4().compose(rest.at.get(`hand${S}`)!.clone(), rest.frame[h], one), g = driver.grip[S].clone(); if (at) g.add(tmp.set(...at));
      const k = 1 / rest.unit, boneRest = new Matrix4().copy(real.matrix);
      frame.multiply(new Matrix4().makeTranslation(g.x, g.y, g.z)); frame.premultiply(new Matrix4().makeScale(k, k, k));
      socket.applyMatrix4(boneRest.invert().multiply(frame)); socket.name = `grip${S}`; if (turn) o.rotation.set(...turn); socket.add(o); real.add(socket); return socket;
    };
    root.updateMatrixWorld(true);
    this.weapon = hold(weapon, 'R', spec.weapon.at); if (offhand) hold(offhand, 'L', spec.offhand!.at, spec.offhand!.turn);
    root.scale.multiplyScalar(rest.unit); this.root.add(root);
    const faces = meshesOf(root).filter((x) => x.morphTargetInfluences?.length), grip = { L: 0, R: 1 }, toe = { L: 0, R: 0 };
    return {
      blade: spec.weapon.blade, cloth: spec.cloth, bulk: spec.bulk ?? 1,
      update: (rig, p, dt, world) => { if (offhand) this.carryShield(offhand, rig, world); grip.L = offhand ? 1 : Math.min(1, p[CH.gripL]); toe.L = p[CH.pitchL]; toe.R = p[CH.pitchR]; driver.update(rig, dt, grip, toe, world); },
      face: (...w) => { for (const f of faces) FACE.forEach((n, i) => { const k = f.morphTargetDictionary![n]; if (k !== undefined) f.morphTargetInfluences![k] = w[i]; }); },
      reset: () => driver.resetHair(), dispose: () => own.forEach((x) => x.dispose()),
    };
  }

  private builtIn(): Shape {
    const { outfit, body } = characterKit(this.kind), mat = characterMaterial(this.uniforms), { bones, skeleton } = createSkeleton();
    const attach = (m: Mesh, bone: BoneName) => { m.castShadow = m.receiveShadow = true; bones[BONE_INDEX[bone]].add(m); };
    const skin = new SkinnedMesh(body, mat);
    skin.frustumCulled = false; skin.castShadow = skin.receiveShadow = true;
    this.root.add(...bones, skin); this.root.updateMatrixWorld(true); skin.bind(skeleton);
    for (const r of outfit.rigid) attach(new Mesh(r.geo, mat), r.bone);
    const w = new Mesh(outfit.weapon, mat); attach(w, 'handR'); this.weapon = new Object3D(); this.weapon.position.y = -0.075; bones[BONE_INDEX.handR].add(this.weapon);
    return { blade: outfit.blade, cloth: outfit.cloth, bulk: this.kind === 'brute' ? 1.3 : 1, update: (rig) => bones.forEach((b, i) => { b.position.copy(rig.pos[i]); b.quaternion.copy(rig.quat[i]); }), face: () => {}, reset: () => {}, dispose: () => mat.dispose() };
  }

  update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3, detail: boolean) {
    const x = lerp(a.prev.x, a.pos.x, alpha), z = lerp(a.prev.z, a.pos.z, alpha), y = lerp(a.prev.y, a.pos.y, alpha);
    const yaw = a.prevYaw + wrap(a.yaw - a.prevYaw) * alpha;
    const adt = sim.frozen ? 0 : dt;
    const pose = this.animator.update(a, sim, adt, x, z, yaw, this.scale, sim.frozen ? 0 : alpha / 60);

    // Settle feet onto stairs and slopes for the character the camera lives behind.
    if (detail && a.grounded && a.state.name !== 'traverse') {
      const c = Math.cos(yaw) * this.scale, s = Math.sin(yaw) * this.scale;
      let low = 0;
      for (let i = 0; i < 2; i++) {
        const ch = i ? CH.footR : CH.footL;
        const g = sim.physics.groundBelow({ x: x + pose[ch] * c + pose[ch + 2] * s, y: y + 0.5, z: z - pose[ch] * s + pose[ch + 2] * c }, 1) ?? y;
        const d = Math.max(-0.3, Math.min(0.35, (g - y) / this.scale));
        this.footY[i] += (d - this.footY[i]) * (1 - Math.exp(-18 * dt));
        low = Math.min(low, this.footY[i]);
        pose[ch + 1] += this.footY[i];
      }
      this.drop += (low - this.drop) * (1 - Math.exp(-12 * dt));
      pose[1] += this.drop;
    }

    solve(this.rig, pose, this.dim);
    this.motion.apply(this.rig, a, sim, adt);
    this.root.position.set(x, y - (a.grounded ? 0.03 : 0), z);
    if (this.shake > 0.001) {
      this.root.position.x += (Math.random() - 0.5) * this.shake; this.root.position.z += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-16 * dt);
    }
    this.root.rotation.y = yaw;
    this.root.updateMatrix(); this.root.updateWorldMatrix(true, false);
    this.shape.update(this.rig, pose, adt, this.root.matrixWorld);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < this.mats.length; i++) this.mats[i].compose(this.rig.pos[i], this.rig.quat[i], one).premultiply(this.root.matrixWorld);

    const [b0, b1] = this.shape.blade;
    this.base.set(0, 0, b0).applyMatrix4(this.weapon.matrixWorld); this.tip.set(0, 0, b1).applyMatrix4(this.weapon.matrixWorld);
    BODY_SPHERES.forEach(([bone, off, r], i) => {
      tmp.set(0, off, 0).applyMatrix4(this.mats[BONE_INDEX[bone]]);
      const s = this.spheres[i]; s.x = tmp.x; s.y = tmp.y; s.z = tmp.z; s.r = r * this.scale * this.shape.bulk;
    });
    this.cloth.forEach((c, i) => c.update(this.mats[BONE_INDEX[this.shape.cloth[i].bone]], dt, wind, this.spheres, y));

    this.expression(a, sim, dt);
    const u = this.uniforms;
    u.uFlash.value *= Math.exp(-15 * dt);
    if (a.state.name === 'dead' && a.faction === 'enemy') {
      const start = a.state.variant === 1 ? 0.3 : 1.6;
      if (a.state.t > start) this.dissolve = Math.min(1.02, this.dissolve + dt * 0.42);
    }
    u.uDissolve.value = this.dissolve;
    const gone = this.dissolve >= 1;
    this.root.visible = this.worldParts.visible = !gone;
  }

  /** Small signs of life: blinking, a hard stare in a fight, bared teeth on a heavy blow or a hit taken. */
  private expression(a: Actor, sim: Simulation, dt: number) {
    const s = a.state; this.blinkT -= dt; if (this.blinkT < -0.16) this.blinkT = 1.8 + Math.random() * 4;
    const blink = s.name === 'dead' ? 1 : this.blinkT < 0 ? Math.sin((-this.blinkT / 0.16) * Math.PI) : 0;
    const fight = a.faction === 'enemy' || sim.inCombat ? 0.55 : 0, strain = s.name === 'attack' || s.name === 'execute' || s.name === 'block' ? 1 : fight;
    const cry = s.name === 'hit' || s.name === 'knockdown' || s.name === 'guardBreak' ? 0.9 : s.name === 'execute' ? 0.7 : s.name === 'attack' && s.attack!.reaction === 'heavy' ? 0.6 : 0;
    this.fierce += (strain - this.fierce) * (1 - Math.exp(-10 * dt)); this.shout += (cry - this.shout) * (1 - Math.exp(-14 * dt));
    this.shape.face(blink, this.fierce, this.shout);
  }

  /** A strapped shield stays upright and turns with the chest, whatever the wrist is doing. */
  private carryShield(o: Object3D, rig: Rig, world: Matrix4) {
    o.parent!.updateWorldMatrix(true, false); o.parent!.getWorldQuaternion(qa).invert(); world.decompose(tmp, qb, one2);
    o.quaternion.copy(qa.multiply(qb).multiply(rig.quat[BONE_INDEX.chest]).multiply(SHIELD)); o.position.set(0.07, 0, 0).applyQuaternion(o.quaternion);
  }
  private shadowed = true;
  /** Skinned meshes skip culling, so distant ones are told to stay out of the shadow pass. */
  setShadow(on: boolean) { if (on === this.shadowed) return; this.shadowed = on; for (const g of [this.root, this.worldParts]) for (const m of meshesOf(g)) m.castShadow = on; }

  resetCloth() { this.cloth.forEach((c) => c.reset()); this.shape.reset(); }
  dispose() { this.root.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); this.cloth.forEach((c) => c.dispose()); this.shape.dispose(); }
}
