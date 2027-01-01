import { Group, type AnimationClip, type Mesh, type MeshStandardMaterial, type Object3D, type WebGLRenderer } from 'three';
import { HERO } from '../../../config/heroMotion';
import { HERO_WEAPONS, WEAPONS, type WeaponId } from '../../../config/weapons';
import { PHONE, fetchAsset } from '../../../state/device';
import { gltf } from '../glb/gltf';
import type { ArcherModels } from './archerGear';
import { ClipBank } from './clipBank';

export interface HeroModel { scene: Object3D; bank: ClipBank; weapons: Map<WeaponId, Object3D>; archer: ArcherModels | null }
let model: HeroModel | null = null, pending: Promise<HeroModel | null> | null = null;
export const heroModel = () => model;

/** A missing file can come back as a web page instead of an error, so the first bytes are checked too. */
export async function fetchGlb(url: string) { const r = await fetchAsset(url).catch(() => null), d = r?.ok ? await r.arrayBuffer() : null; return d && d.byteLength > 1000 && new DataView(d).getUint32(0, true) === 0x46546c67 ? d : null; }
/** Keeps textures clear at a slant. */
export function sharpen(gl: WebGLRenderer | null, ...roots: Object3D[]) {
  const aniso = gl ? Math.min(PHONE ? 2 : 8, gl.capabilities.getMaxAnisotropy()) : 4;
  for (const o of roots) o.traverse((m) => { const mat = (m as Mesh).material as MeshStandardMaterial | undefined; if (mat) for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap]) if (t) t.anisotropy = aniso; });
}
/** The weapon to show for an id: its own model, or its stand-in when the file is not here. */
export const weaponFor = (m: HeroModel, id: WeaponId): WeaponId => (m.weapons.has(id) ? id : WEAPONS[id].standIn ?? id);

/**
 * Loads the official Ade once and keeps him. The file is not in the public repository, so a copy of the project without
 * it is normal: then this quietly returns null and the older body in models/ade.glb plays instead.
 */
export function loadHero(gl: WebGLRenderer | null): Promise<HeroModel | null> {
  return (pending ??= (async () => {
    const data = (await fetchGlb(HERO.url)) ?? (await fetchGlb(HERO.backup)); if (!data) return null;
    const loader = gltf(), g = await loader.parseAsync(data, ''), weapons = new Map<WeaponId, Object3D>();
    await Promise.all(HERO_WEAPONS.map(async (id) => { const d = await fetchGlb(WEAPONS[id].url); if (d) weapons.set(id, (await loader.parseAsync(d, '')).scene); }));
    const [bow, arrow, quiver] = await Promise.all(['hunters-bow', 'hunters-arrow', 'leather-quiver'].map(async (n) => { const d = await fetchGlb(`models/private/${n}.glb`); return d && (await loader.parseAsync(d, '')).scene; })), archer = bow && arrow && quiver ? { bow, arrow, quiver } : null;
    sharpen(gl, g.scene, ...weapons.values(), ...(archer ? [bow!, arrow!, quiver!] : []));
    const scene = new Group(); scene.add(g.scene); scene.updateMatrixWorld(true);
    return (model = { scene, bank: new ClipBank(scene, g.animations as AnimationClip[]), weapons, archer });
  })().catch((e) => { console.error('Could not load the official Ade; using the older body instead.', e); return null; }));
}
