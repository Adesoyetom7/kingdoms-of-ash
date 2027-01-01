import { BufferGeometry, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, SRGBColorSpace, Texture, TextureLoader, Vector3, Box3, type WebGLRenderer } from 'three';
import { gltf } from './gltf';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MODELS, type ModelSpec } from '../../../config/models';
import type { Kind } from '../clips';
import { fetchAsset } from '../../../state/device';
import { readRest, type Rest } from './rest';

export interface LoadedModel { spec: ModelSpec; scene: Object3D; rest: Rest; weapon: Object3D; offhand?: Object3D }
const models = new Map<Kind, LoadedModel>(), textures = new Map<string, Texture>();
export const modelFor = (k: Kind) => models.get(k === 'straggler' || k === 'commander' ? 'soldier' : k === 'general' ? 'guardian' : k);
export const clothImage = (url: string) => textures.get(url)!;

/** Fetches every character file once, before the first frame. A file that fails leaves that character on its built-in body. */
export async function loadModels(gl: WebGLRenderer | null, onProgress?: (u: number) => void, only?: Kind[]) {
  const loader = gltf(), tl = new TextureLoader(), aniso = gl ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 4;
  const load = async (u: string) => loader.parseAsync(await (await fetchAsset(u)).arrayBuffer(), '');
  const list = (Object.entries(MODELS) as [Kind, ModelSpec][]).filter(([k]) => !only || only.includes(k));
  let done = 0; const total = list.length * 2, tick = () => onProgress?.(++done / total);
  await Promise.all(list.map(async ([kind, spec]) => {
    try {
      const [body, weapon, offhand] = await Promise.all([load(spec.url), load(spec.weapon.url), spec.offhand ? load(spec.offhand.url) : undefined]);
      tick();
      await Promise.all([...new Set(spec.cloth.map((c) => c.texture!))].map(async (u) => { if (!textures.has(u)) { const blob = URL.createObjectURL(await (await fetch(u)).blob()), t = await tl.loadAsync(blob); URL.revokeObjectURL(blob); t.colorSpace = SRGBColorSpace; t.anisotropy = aniso; textures.set(u, t); } }));
      const scene = body.scene; scene.updateMatrixWorld(true);
      for (const o of [scene, weapon.scene, offhand?.scene]) o?.traverse((m) => { const mat = (m as Mesh).material as MeshStandardMaterial | undefined; if (mat) for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) t.anisotropy = aniso; });
      const box = new Box3().setFromObject(scene), unit = spec.height / (box.max.y - Math.min(0, box.min.y));
      models.set(kind, { spec, scene, rest: readRest(scene, Math.abs(unit - 1) < 0.06 ? 1 : unit), weapon: weapon.scene, offhand: offhand?.scene });
    } catch (e) { console.error(`Could not load the model for ${kind}; using the built-in body instead.`, e); }
    tick();
  }));
}

/** A private copy of the skeleton for one actor. Geometry and textures are shared between copies. */
export function instantiate(m: LoadedModel) {
  const root = clone(m.scene), prop = (o?: Object3D) => o?.clone(true);
  return { root, weapon: prop(m.weapon)!, offhand: prop(m.offhand) };
}
export const meshesOf = (o: Object3D) => { const out: (Mesh<BufferGeometry, Material> | SkinnedMesh)[] = []; o.traverse((x) => { if ((x as Mesh).isMesh) out.push(x as Mesh<BufferGeometry, Material>); }); return out; };
export { Matrix4, Quaternion, Vector3 };
