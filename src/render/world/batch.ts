import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise2, terrainHeight } from '../../level/terrain';
import { KIND, type SurfaceKind } from './materials';

/** The region's colours, read off the approved environment sheet: laterite earth, sun-warmed stone, bronze, maroon. */
export const PAL = {
  earth: 0xa8754a, earthDark: 0x7d5234, stone: 0xa08a6c, stoneDark: 0x786650, relief: 0xb09470, wood: 0x57402f, char: 0x201a17, bark: 0x6a5846, thatch: 0xa98f5e, thatchDark: 0x6f5a3a,
  bronze: 0xa8763c, bronzeDark: 0x65482a, ash: 0x837a72, maroon: 0x6e1a1c, ember: 0xff2408, gold: 0xffa030, clay: 0x8f5232,
};
export interface Look { color: number; kind: SurfaceKind; rough?: number; metal?: number }
export const L = {
  earth: { color: PAL.earth, kind: 'earth' }, earthDark: { color: PAL.earthDark, kind: 'earth' }, relief: { color: PAL.relief, kind: 'relief' }, stone: { color: PAL.stone, kind: 'stone' }, stoneDark: { color: PAL.stoneDark, kind: 'stone' }, rough: { color: PAL.stone, kind: 'rough' },
  carved: { color: PAL.stone, kind: 'relief' }, wood: { color: PAL.wood, kind: 'wood' }, char: { color: PAL.char, kind: 'wood' }, bark: { color: PAL.bark, kind: 'cliff' }, thatch: { color: PAL.thatch, kind: 'thatch' }, thatchDark: { color: PAL.thatchDark, kind: 'thatch' }, cliff: { color: 0x8d6a50, kind: 'cliff' },
  bronze: { color: PAL.bronze, kind: 'metal', rough: 0.45, metal: 0.85 }, bronzeDark: { color: PAL.bronzeDark, kind: 'metal', rough: 0.55, metal: 0.8 }, ash: { color: PAL.ash, kind: 'ash' }, clay: { color: PAL.clay, kind: 'earth', rough: 0.7 }, cloth: { color: PAL.maroon, kind: 'earth' }, clothPale: { color: 0x9c8462, kind: 'earth' },
  ember: { color: PAL.ember, kind: 'ash', metal: 2 }, coal: { color: 0xff5a14, kind: 'ash', metal: 2 }, rot: { color: 0x1c0f10, kind: 'ash', rough: 0.35 }, gold: { color: PAL.gold, kind: 'ash', metal: 2 }, hall: { color: 0x9a5a20, kind: 'ash', metal: 2 },
} satisfies Record<string, Look>;

const up = new Vector3(0, 1, 0), q = new Quaternion(), m = new Matrix4(), c = new Color(), tv = new Vector3();
export type At = { x?: number; y?: number; z?: number; yaw?: number; rx?: number; rz?: number; s?: [number, number, number] };

/** Collects painted geometry and merges it into a few chunks along the path, so the whole level is ~10 draw calls. */
export class Batch {
  private bins = new Map<number, BufferGeometry[]>();
  constructor(private chunk = 22) {}

  add(geo: BufferGeometry, look: Look, at: At = {}, wobble = 0, base?: number) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const e = new Matrix4().makeRotationZ(at.rz ?? 0).premultiply(m.makeRotationX(at.rx ?? 0)).premultiply(m.makeRotationY(at.yaw ?? 0));
    if (at.s) e.multiply(m.makeScale(...at.s));
    g.applyMatrix4(e); g.translate(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    const p = g.attributes.position, n = p.count;
    if (wobble) {
      // Displacement depends only on world position, so neighbouring pieces stay sealed.
      for (let i = 0; i < n; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        p.setXYZ(i, x + (noise2(z * 0.9 + 3, y * 0.9) - 0.5) * wobble, y + (noise2(x * 0.8, z * 0.8 + 7) - 0.5) * wobble * 0.7, z + (noise2(x * 0.9, y * 0.9 + 5) - 0.5) * wobble);
      }
    }
    const col = new Float32Array(n * 3), surf = new Float32Array(n * 3);
    c.set(look.color);
    for (let i = 0; i < n; i++) {
      // Cheap contact shading: surfaces darken toward the ground they stand on.
      const ao = base === undefined || look.metal === 2 ? 1 : 0.5 + 0.5 * Math.min(1, Math.max(0, (p.getY(i) - base) / 1.1));
      col[i * 3] = c.r * ao; col[i * 3 + 1] = c.g * ao; col[i * 3 + 2] = c.b * ao;
      surf[i * 3] = look.rough ?? 0.95; surf[i * 3 + 1] = look.metal ?? 0; surf[i * 3 + 2] = KIND[look.kind];
    }
    g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('aSurf', new BufferAttribute(surf, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aSurf'].includes(k)) g.deleteAttribute(k);
    g.computeBoundingBox();
    const key = Math.floor(g.boundingBox!.getCenter(tv).z / this.chunk);
    let bin = this.bins.get(key);
    if (!bin) this.bins.set(key, (bin = []));
    bin.push(g);
  }
  beam(a: [number, number, number], b: [number, number, number], r: number, look: Look, r2 = r, sides = 6) {
    const A = new Vector3(...a), d = new Vector3(...b).sub(A), len = d.length();
    const g = new CylinderGeometry(r2, r, len, sides); g.translate(0, len / 2, 0);
    g.applyQuaternion(q.setFromUnitVectors(up, d.normalize()));
    this.add(g, look, { x: a[0], y: a[1], z: a[2] });
  }
  build() { return [...this.bins.values()].map((b) => { const g = mergeGeometries(b)!; g.computeBoundingSphere(); return g; }); }
}

/** Battered block: wider at the foot, subdivided enough for the earth to look hand-shaped. */
export function block(w: number, h: number, d: number, taper = 0, div = 1.0) {
  const g = new BoxGeometry(w, h, d, Math.max(1, Math.round(w / div)), Math.max(1, Math.round(h / div)), Math.max(1, Math.round(d / div)));
  g.translate(0, h / 2, 0);
  if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - taper * (p.getY(i) / h); p.setZ(i, p.getZ(i) * k); } }
  return g;
}

export function rock(b: Batch, x: number, z: number, size: number, r: () => number, look: Look, y = terrainHeight(x, z)) {
  b.add(new IcosahedronGeometry(size, size > 0.5 ? 1 : 0), look, { x, y: y + size * 0.25, z, yaw: r() * 6, rx: r() * 3, s: [1, 0.6 + r() * 0.3, 0.75 + r() * 0.5] }, size * 0.5, y);
}
