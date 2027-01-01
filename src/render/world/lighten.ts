import { type BufferAttribute, BufferGeometry, type Camera, type InterleavedBufferAttribute, type Mesh, Uint32BufferAttribute, Vector3 } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

/**
 * Cheaper outlines for bodies and stonework. A shadow is soft and dark, so it is cast by a much simpler copy of the same shape,
 * and a body far from the lens is drawn by a simpler one too. All three share their points: the simpler outlines are only extra
 * lists of corners behind the full one, and the right stretch of that list is chosen just before each draw.
 */
interface Parts { full: [number, number]; far: [number, number]; shade: [number, number] }
const done = new WeakMap<BufferGeometry, Parts>();
export const LIGHT = { /** Metres from the lens beyond which a body is drawn by its simpler outline. */ far: 11, farKeeps: 0.34, shadeKeeps: 0.16 };
export const lightenReady = () => MeshoptSimplifier.ready;

/** Adds the simpler outlines to a shape, once. Small shapes stay as they are. */
export function lighten(g: BufferGeometry, far = true): Parts | null {
  const had = done.get(g); if (had) return had; const index = g.index, p = g.attributes.position as BufferAttribute | InterleavedBufferAttribute; if (!index || index.count < 4500 || !MeshoptSimplifier.supported) return null;
  const n = p.count, at = new Float32Array(n * 3), first = new Uint32Array(n), known = new Map<string, number>(), src = new Uint32Array(index.count), one = new Uint32Array(index.count);
  // For a shadow only the place of a point matters, so points split by a texture seam count as one.
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`; at.set([x, y, z], i * 3); const f = known.get(k); if (f === undefined) known.set(k, i); first[i] = f ?? i; }
  for (let i = 0; i < src.length; i++) { src[i] = index.getX(i); one[i] = first[src[i]]; }
  const to = (k: number) => Math.floor((src.length * k) / 3) * 3;
  let shade = MeshoptSimplifier.simplify(one, at, 3, to(LIGHT.shadeKeeps), 0.012)[0]; if (shade.length > src.length * 0.35) shade = MeshoptSimplifier.simplifySloppy(one, at, 3, null, to(0.25), 0.022)[0]; // made of loose pieces: only the rough way gets anywhere
  const thin = far ? MeshoptSimplifier.simplify(src, at, 3, to(LIGHT.farKeeps), 0.02)[0] : new Uint32Array(0);
  const all = new Uint32Array(src.length + thin.length + shade.length); all.set(src); all.set(thin, src.length); all.set(shade, src.length + thin.length);
  const parts: Parts = { full: [0, src.length], far: far ? [src.length, thin.length] : [0, src.length], shade: [src.length + thin.length, shade.length] };
  g.setIndex(new Uint32BufferAttribute(all, 1)); g.setDrawRange(...parts.full); done.set(g, parts); return parts;
}

/** A rough far copy for stonework whose own far copy is still heavy. Its texture runs a little where seams met, which nobody sees from there. */
export function distantCopy(g: BufferGeometry, keep: number): BufferGeometry | null {
  const index = g.index, p = g.attributes.position; if (!index || !MeshoptSimplifier.supported) return null;
  const at = new Float32Array(p.count * 3), src = new Uint32Array(index.count); for (let i = 0; i < p.count; i++) at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); for (let i = 0; i < src.length; i++) src[i] = index.getX(i);
  const o = new BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setIndex(new Uint32BufferAttribute(MeshoptSimplifier.simplifySloppy(src, at, 3, null, Math.floor((src.length * keep) / 3) * 3, 0.03)[0], 1)); o.boundingSphere = g.boundingSphere; return o;
}

const here = new Vector3(), eye = new Vector3();
/** Makes a body choose its outline by itself. */
export function lightly(m: Mesh) {
  const parts = lighten(m.geometry); if (!parts) return;
  m.onBeforeShadow = () => m.geometry.setDrawRange(...parts.shade);
  m.onBeforeRender = (_r, _s, cam: Camera) => { here.setFromMatrixPosition(m.matrixWorld); eye.setFromMatrixPosition(cam.matrixWorld); m.geometry.setDrawRange(...(here.distanceTo(eye) * ((cam as { fov?: number }).fov ?? 50) / 50 > LIGHT.far ? parts.far : parts.full)); };
}
