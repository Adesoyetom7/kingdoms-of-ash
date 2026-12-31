import { Bone, BufferAttribute, BufferGeometry, Color, Matrix4, Skeleton, Vector3 } from 'three';
import { BIND_RIG, BONES, BONE_INDEX, type BoneName } from './skeleton';

/**
 * Bodies are described as tapered capsules attached to bones, blended into one surface, and skinned
 * automatically. This gives organic, cloth-over-muscle placeholder characters with no modelling tool,
 * and any of them can be swapped for an authored GLB later without touching the animator.
 */
export interface Part {
  bone: BoneName;
  /** Ends and radii in the bone's bind frame. */
  a: [number, number, number]; b: [number, number, number]; ra: number; rb: number;
  color: number; rough?: number; metal?: number;
  /** Squash along the bone's z, for flat chests and feet. */
  flat?: number;
  /** Blend distance with neighbours. Small values keep a crisp seam, as for armour over cloth. */
  k?: number;
}

const bindMatrix = (b: BoneName) => new Matrix4().compose(BIND_RIG.pos[BONE_INDEX[b]], BIND_RIG.quat[BONE_INDEX[b]], new Vector3(1, 1, 1));

export function buildBody(parts: Part[], cell = 0.021): BufferGeometry {
  const prims = parts.map((p) => {
    const inv = bindMatrix(p.bone).invert();
    const a = new Vector3(...p.a), b = new Vector3(...p.b), ab = b.clone().sub(a);
    const c = new Color(p.color);
    return { e: inv.elements, ax: a.x, ay: a.y, az: a.z, dx: ab.x, dy: ab.y, dz: ab.z, dd: ab.lengthSq() || 1e-6, ra: p.ra, rb: p.rb, fz: 1 / (p.flat ?? 1), k: p.k ?? 0.035, bone: BONE_INDEX[p.bone], r: c.r, g: c.g, b: c.b, rough: p.rough ?? 0.75, metal: p.metal ?? 0 };
  });
  const box = { min: new Vector3(1e9, 1e9, 1e9), max: new Vector3(-1e9, -1e9, -1e9) }, w = new Vector3();
  for (const p of parts) for (const [pt, r] of [[p.a, p.ra], [p.b, p.rb]] as const) {
    w.set(...pt).applyMatrix4(bindMatrix(p.bone));
    box.min.min(w.clone().subScalar(r + cell * 2)); box.max.max(w.clone().addScalar(r + cell * 2));
  }
  const nx = Math.ceil((box.max.x - box.min.x) / cell) + 1, ny = Math.ceil((box.max.y - box.min.y) / cell) + 1, nz = Math.ceil((box.max.z - box.min.z) / cell) + 1;

  const dist = (q: (typeof prims)[number], x: number, y: number, z: number) => {
    const e = q.e;
    const lx = e[0] * x + e[4] * y + e[8] * z + e[12] - q.ax, ly = e[1] * x + e[5] * y + e[9] * z + e[13] - q.ay, lz = (e[2] * x + e[6] * y + e[10] * z + e[14] - q.az) * q.fz;
    const t = Math.min(1, Math.max(0, (lx * q.dx + ly * q.dy + lz * q.dz) / q.dd));
    return (Math.hypot(lx - q.dx * t, ly - q.dy * t, lz - q.dz * t) - (q.ra + (q.rb - q.ra) * t)) * Math.min(1, 1 / q.fz);
  };
  const field = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const q of prims) {
      const v = dist(q, x, y, z), h = Math.max(q.k - Math.abs(d - v), 0) / q.k;
      d = Math.min(d, v) - h * h * q.k * 0.25;
    }
    return d;
  };

  const grid = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grid[at(i, j, k)] = field(box.min.x + i * cell, box.min.y + j * cell, box.min.z + k * cell);

  // Naive surface nets: one vertex per cell the surface crosses, one quad per crossed edge.
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], idx: number[] = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { corner[c] = grid[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (corner[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      if (corner[a] < 0 === corner[b] < 0) continue;
      const t = corner[a] / (corner[a] - corner[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    cellVert[at(i, j, k)] = pos.length / 3;
    pos.push(box.min.x + (i + sx / n) * cell, box.min.y + (j + sy / n) * cell, box.min.z + (k + sz / n) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = grid[at(i, j, k)] < 0;
    if (s !== grid[at(i + 1, j, k)] < 0) quad(cellVert[at(i, j - 1, k - 1)], cellVert[at(i, j, k - 1)], cellVert[at(i, j, k)], cellVert[at(i, j - 1, k)], !s);
    if (s !== grid[at(i, j + 1, k)] < 0) quad(cellVert[at(i - 1, j, k - 1)], cellVert[at(i - 1, j, k)], cellVert[at(i, j, k)], cellVert[at(i, j, k - 1)], !s);
    if (s !== grid[at(i, j, k + 1)] < 0) quad(cellVert[at(i - 1, j - 1, k)], cellVert[at(i, j - 1, k)], cellVert[at(i, j, k)], cellVert[at(i - 1, j, k)], !s);
  }

  const count = pos.length / 3;
  const normal = new Float32Array(count * 3), color = new Float32Array(count * 3), mr = new Float32Array(count * 2);
  const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
  const perBone = new Float32Array(BONES.length), h = 0.006;
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const gx = field(x + h, y, z) - field(x - h, y, z), gy = field(x, y + h, z) - field(x, y - h, z), gz = field(x, y, z + h) - field(x, y, z - h), gl = Math.hypot(gx, gy, gz) || 1;
    normal.set([gx / gl, gy / gl, gz / gl], v * 3);
    perBone.fill(0);
    let cw = 0, r = 0, g = 0, b = 0, ro = 0, me = 0;
    for (const q of prims) {
      const d = Math.max(0, dist(q, x, y, z));
      perBone[q.bone] = Math.max(perBone[q.bone], Math.exp(-d / 0.022));
      const wc = Math.exp(-d / 0.0045); // tight, so painted regions keep an edge
      cw += wc; r += q.r * wc; g += q.g * wc; b += q.b * wc; ro += q.rough * wc; me += q.metal * wc;
    }
    color.set([r / cw, g / cw, b / cw], v * 3); mr.set([ro / cw, me / cw], v * 2);
    const top = [...perBone.keys()].sort((m, n) => perBone[n] - perBone[m]).slice(0, 4);
    const sum = top.reduce((n, i) => n + perBone[i], 0) || 1;
    top.forEach((bi, i) => { skinIndex[v * 4 + i] = bi; skinWeight[v * 4 + i] = perBone[bi] / sum; });
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(normal, 3));
  geo.setAttribute('color', new BufferAttribute(color, 3));
  geo.setAttribute('aMR', new BufferAttribute(mr, 2));
  geo.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  geo.setIndex(idx);
  return geo;
}

/** Flat skeleton: every bone is a direct child of the character root and is posed in character space. */
export function createSkeleton() {
  const bones = BONES.map((name, i) => {
    const b = new Bone(); b.name = name;
    b.position.copy(BIND_RIG.pos[i]); b.quaternion.copy(BIND_RIG.quat[i]);
    return b;
  });
  const inverses = BONES.map((b) => bindMatrix(b).invert());
  return { bones, skeleton: new Skeleton(bones, inverses) };
}
