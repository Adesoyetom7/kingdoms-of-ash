import type { AnimationClip, Object3D } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { gltf } from './gltf';
import { CLIPS, type ClipSet, type ClipSlot, type Slot } from '../../../config/animations';
import type { Kind } from '../clips';
import { retarget, type CanonClip } from './retarget';

export interface ReadyClip extends ClipSlot { data: CanonClip }
export type ReadySet = Partial<Record<Slot, ReadyClip>>;
const sets = new Map<Kind, ReadySet>(), files = new Map<string, Promise<{ root: Object3D; clips: AnimationClip[] }>>();
export const clipsFor = (k: Kind): ReadySet => sets.get(k) ?? {};

function open(url: string) {
  let f = files.get(url);
  if (!f) {
    f = /\.fbx$/i.test(url) ? new FBXLoader().loadAsync(url).then((root) => ({ root, clips: root.animations })) : gltf().loadAsync(url).then((g) => ({ root: g.scene, clips: g.animations }));
    files.set(url, f);
  }
  return f;
}
/** Loads and converts one character's outside clips. A clip that cannot be read is skipped and its slot keeps the built-in motion. */
export async function loadClipSet(kind: Kind, set: ClipSet) {
  const out: ReadySet = {};
  for (const [slot, def] of Object.entries(set) as [Slot, ClipSlot][]) {
    try {
      const { root, clips } = await open(def.file), clip = def.clip ? clips.find((c) => c.name.toLowerCase().endsWith(def.clip!.toLowerCase())) : clips.reduce((a, b) => (b.duration > a.duration ? b : a));
      if (!clip) throw new Error(`no animation named ${def.clip}; the file has ${clips.map((c) => c.name).join(', ')}`);
      out[slot] = { ...def, data: retarget(clip, root) };
    } catch (e) { console.error(`Animation for ${kind} / ${slot} (${def.file}) was skipped:`, e); }
  }
  sets.set(kind, out);
}
export const loadAllClips = () => Promise.all((Object.entries(CLIPS) as [Kind, ClipSet][]).map(([k, s]) => loadClipSet(k, s)));
