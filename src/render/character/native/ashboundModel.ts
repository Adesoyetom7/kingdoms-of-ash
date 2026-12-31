import { Group, type AnimationClip, type Object3D, type WebGLRenderer } from 'three';
import { ASHBOUND } from '../../../config/ashbound';
import { WEAPONS, type WeaponId } from '../../../config/weapons';
import { gltf } from '../glb/gltf';
import { ClipBank } from './clipBank';
import { fetchGlb, sharpen } from './heroModel';

export interface AshboundModel { scene: Object3D; bank: ClipBank; weapons: Map<WeaponId, Object3D> }
let model: AshboundModel | null = null, pending: Promise<AshboundModel | null> | null = null;
export const ashboundModel = () => model;

/**
 * Loads the official Ashbound Soldier, his blade and his shield once, however many soldiers there are. Every soldier shares
 * this geometry, these textures and these clips. The files are not in the public repository, so without them this quietly
 * returns null and the older soldier in models/soldier.glb plays instead.
 */
export function loadAshbound(gl: WebGLRenderer | null): Promise<AshboundModel | null> {
  return (pending ??= (async () => {
    const [body, blade, shield] = await Promise.all([ASHBOUND.url, WEAPONS[ASHBOUND.blade].url, WEAPONS[ASHBOUND.shield].url].map(fetchGlb)); if (!body || !blade || !shield) return null;
    const loader = gltf(), [g, b, s] = await Promise.all([body, blade, shield].map((d) => loader.parseAsync(d, '')));
    sharpen(gl, g.scene, b.scene, s.scene); const scene = new Group(); scene.add(g.scene); scene.updateMatrixWorld(true);
    return (model = { scene, bank: new ClipBank(scene, g.animations as AnimationClip[]), weapons: new Map<WeaponId, Object3D>([[ASHBOUND.blade, b.scene], [ASHBOUND.shield, s.scene]]) });
  })().catch((e) => { console.error('Could not load the official Ashbound Soldier; using the older body instead.', e); return null; }));
}
