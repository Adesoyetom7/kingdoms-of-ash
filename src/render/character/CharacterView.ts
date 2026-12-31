import { Group, Mesh, SkinnedMesh, Vector3, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three';
import type { Simulation } from '../../sim/simulation';
import { lerp, wrap } from '../../sim/math';
import type { Actor } from '../../sim/types';
import { CH } from './pose';
import { Animator } from './animator';
import { buildBody, createSkeleton } from './bodyMesh';
import type { Kind } from './clips';
import { Cloth, type BodySphere } from './cloth';
import { characterMaterial, createUniforms, type CharacterUniforms } from './material';
import { createOutfit, type Outfit } from './outfits';
import { BONE_INDEX, newRig, solve, type BoneName } from './skeleton';

interface Kit { outfit: Outfit; body: BufferGeometry }
const kits = new Map<Kind, Kit>();
/** Geometry is built once per kind, during loading, and shared by every instance. */
export function characterKit(kind: Kind): Kit {
  let k = kits.get(kind);
  if (!k) { const outfit = createOutfit(kind); k = { outfit, body: buildBody(outfit.body) }; kits.set(kind, k); }
  return k;
}

const BODY_SPHERES: [BoneName, number, number][] = [['hips', 0.02, 0.17], ['chest', 0.02, 0.17], ['chest', 0.16, 0.18], ['legL', -0.15, 0.125], ['legR', -0.15, 0.125], ['legL', -0.32, 0.105], ['legR', -0.32, 0.105], ['shinL', -0.14, 0.09], ['shinR', -0.14, 0.09]];
const tmp = new Vector3();

/** Draws one actor. Reads the simulation, never writes to it. */
export class CharacterView {
  readonly root = new Group();
  readonly worldParts = new Group();
  readonly uniforms: CharacterUniforms;
  readonly animator: Animator;
  readonly tip = new Vector3(); readonly base = new Vector3();
  readonly bones: Object3D[];
  private rig = newRig();
  private cloth: Cloth[] = [];
  private spheres: BodySphere[];
  private hand: Object3D;
  private footY = [0, 0]; private drop = 0;
  private kit: Kit;
  private materials: MeshStandardMaterial[] = [];
  dissolve = 0;
  shake = 0;

  constructor(readonly kind: Kind, readonly scale: number) {
    this.kit = characterKit(kind);
    const { outfit, body } = this.kit;
    this.uniforms = createUniforms(outfit.glow);
    const mat = characterMaterial(this.uniforms);
    this.materials.push(mat);
    const { bones, skeleton } = createSkeleton();
    this.bones = bones;
    const skin = new SkinnedMesh(body, mat);
    skin.frustumCulled = false; skin.castShadow = skin.receiveShadow = true;
    this.root.add(...bones, skin);
    this.root.updateMatrixWorld(true);
    skin.bind(skeleton);
    for (const r of outfit.rigid) this.attach(new Mesh(r.geo, mat), r.bone);
    this.attach(new Mesh(outfit.weapon, mat), 'handR');
    this.hand = bones[BONE_INDEX.handR];
    for (const c of outfit.cloth) { const cl = new Cloth(c, this.uniforms, scale); this.cloth.push(cl); this.worldParts.add(cl.mesh); }
    this.spheres = BODY_SPHERES.map(() => ({ x: 0, y: 0, z: 0, r: 0 }));
    this.root.scale.setScalar(scale);
    this.animator = new Animator(kind);
  }
  private attach(m: Mesh, bone: BoneName) { m.castShadow = m.receiveShadow = true; this.bones[BONE_INDEX[bone]].add(m); }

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

    solve(this.rig, pose);
    for (let i = 0; i < this.bones.length; i++) { this.bones[i].position.copy(this.rig.pos[i]); this.bones[i].quaternion.copy(this.rig.quat[i]); }
    this.root.position.set(x, y - (a.grounded ? 0.03 : 0), z);
    if (this.shake > 0.001) {
      this.root.position.x += (Math.random() - 0.5) * this.shake; this.root.position.z += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-16 * dt);
    }
    this.root.rotation.y = yaw;
    this.root.updateMatrixWorld(true);

    const [b0, b1] = this.kit.outfit.blade;
    this.base.set(0, -0.075, b0).applyMatrix4(this.hand.matrixWorld); this.tip.set(0, -0.075, b1).applyMatrix4(this.hand.matrixWorld);
    BODY_SPHERES.forEach(([bone, off, r], i) => {
      tmp.set(0, off, 0).applyMatrix4(this.bones[BONE_INDEX[bone]].matrixWorld);
      const s = this.spheres[i]; s.x = tmp.x; s.y = tmp.y; s.z = tmp.z; s.r = r * this.scale * (this.kind === 'brute' ? 1.3 : 1);
    });
    this.cloth.forEach((c, i) => c.update(this.bones[BONE_INDEX[this.kit.outfit.cloth[i].bone]].matrixWorld, dt, wind, this.spheres, y));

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

  resetCloth() { this.cloth.forEach((c) => c.reset()); }
  dispose() { this.cloth.forEach((c) => c.dispose()); this.materials.forEach((m) => m.dispose()); }
}
