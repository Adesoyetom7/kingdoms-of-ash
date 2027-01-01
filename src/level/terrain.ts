/** Analytic ground for the Fallen Homeland. Pure functions: physics, rendering and placement all sample this. */
export const TERRAIN = { minX: -112, maxX: 112, minZ: -524, maxZ: 28, cell: 1 } as const;

type Table = readonly (readonly [z: number, value: number])[];
// Tables run from the start of the region (z = 28) to the back of the Throne Court (z = -520). The parts of the chapter are named in fallenHomeland.ts.
const WIDTH: Table = [
  [28, 6], [15, 10], [4, 13], [-15, 13], [-24, 9.5], [-34, 17], [-64, 17], [-71, 8], [-78, 6.5], // shelter, fields, village, market
  [-88, 9], [-93, 15], [-106, 16], [-113, 10], [-121, 10.5], [-138, 11], [-143, 14], [-152, 13], [-160, 7], // the Hunter's Wood
  [-167, 9], [-175, 17.5], [-226, 18], [-233, 9], [-238, 8], // the guarded road
  [-245, 18], [-269, 18], [-275, 7.5], // the commander's yard
  [-281, 8.5], [-305, 9], [-311, 14], [-329, 14], [-334, 9.5], [-339, 9.5], // the royal passage
  [-345, 20], [-397, 20], [-402, 8], [-406, 8], // the sanctuary
  [-411, 17], [-434, 18], [-437, 7], [-448, 7], [-453, 23], [-490, 23], [-520, 20], // the Warfield, the stair and the Throne Court
];
const ELEVATION: Table = [[28, 0], [10, 0], [-20, 0.6], [-34, 1], [-72, 2.2], [-90, 4], [-104, 4.4], [-122, 5.2], [-140, 6], [-160, 5], [-200, 4], [-236, 4.6], [-275, 5], [-281, 5.2], [-303, 7.2], [-330, 7.2], [-345, 7.4], [-402, 7.8], [-435, 8.2], [-437, 8.2], [-448, 12.2], [-520, 12.2]];

/** Cuts across the road: the dry gully in the wood, and the gorge of the royal river. `floor` is its height, not its depth. */
export const RAVINES = [{ near: -124, far: -135.4, floor: -4.5 }, { near: -281, far: -303.6, floor: -17 }] as const;
/** Is this stretch within `pad` metres of a cut? Nothing is planted or laid there. */
export const inRavine = (z: number, pad = 0) => RAVINES.some((r) => z < r.near + pad && z > r.far - pad);

const sample = (t: Table, z: number) => {
  if (z >= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (z >= t[i][0]) {
      const [z0, a] = t[i - 1], [z1, b] = t[i];
      return a + ((b - a) * (z - z0)) / (z1 - z0);
    }
  }
  return t[t.length - 1][1];
};
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const noise2 = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

/** The road winds: a long bend through the fields, a deeper one through the wood, a shallow one along the cliff. Straight where the kings built. */
export const centreX = (z: number) => {
  const s = -z; if (s > 0 && s <= 75) return 5 * Math.sin((s * Math.PI) / 75);
  if (s > 75 && s <= 165) return -5.5 * Math.sin(((s - 75) / 90) * Math.PI * 2);
  return s > 165 && s < 236 ? -3 * Math.sin(((s - 165) / 71) * Math.PI * 2) : 0;
};
export const pathHalfWidth = (z: number) => sample(WIDTH, z);
export const elevation = (z: number) => sample(ELEVATION, z);

/** How far the east side is an open cliff over the valley (1) rather than a rising bank (0). */
export const dropAt = (z: number) => Math.max(smooth(17, 9, z) * smooth(-76, -68, z), smooth(-168, -176, z) * smooth(-236, -228, z));
export const VALLEY = { floor: -15, water: -13.2 } as const;
/** Where the ground is laid stone rather than earth, and so quite flat. */
const laid = (z: number) => z < -436 || (z < -276 && z > -281);
/** Banks stay low where there is something worth seeing over them, and close in where there is not. */
const bankAt = (z: number) => 0.62 + 0.38 * Math.max(smooth(-76, -84, z) * smooth(-96, -88, z), smooth(-278, -284, z) * smooth(-312, -304, z), smooth(-434, -440, z));

export function terrainHeight(x: number, z: number): number {
  const off = Math.abs(x - centreX(z)) - pathHalfWidth(z);
  let h = elevation(z);
  const flat = laid(z) ? 0 : 1;
  h += (noise2(x * 0.35, z * 0.35) - 0.5) * 0.22 * flat;
  if (off > 0) {
    const ridge = noise2(x * 0.12 + 9, z * 0.12) * 5 + noise2(x * 0.4, z * 0.4) * 1.4;
    const bank = h + smooth(0, 6.5, off) * (8 + ridge) * bankAt(z) + Math.max(0, off - 6) * 0.08;
    const k = x > centreX(z) ? dropAt(z) : 0;
    if (k > 0) {
      // A low rocky lip, a broken cliff in two shelves, the valley floor, then the next plateau.
      const lip = h + smooth(0, 0.9, off) * 0.35 + noise2(x * 0.5, z * 0.5) * 0.5 * smooth(0.4, 1.4, off), jag = noise2(z * 0.23, 4) * 2.4;
      const cliff = smooth(1.6 + jag, 4 + jag, off) * 0.55 + smooth(6 + jag, 10 + jag, off) * 0.45, floor = VALLEY.floor + noise2(x * 0.09, z * 0.09) * 4, far = smooth(70, 80, off + noise2(z * 0.05, 7) * 14) * (17 + ridge * 1.5);
      h = bank * (1 - k) + (lip * (1 - cliff) + floor * cliff + far) * k;
    } else h = bank;
  }
  for (const r of RAVINES) {
    if (z > r.near + 1 || z < r.far - 1) continue;
    const cut = smooth(r.near + 0.6, r.near - 1.4, z) * smooth(r.far - 0.6, r.far + 1.4, z);
    if (cut > 0) h = h * (1 - cut) + (r.floor + noise2(x * 0.2, z * 0.3) * 4) * cut;
  }
  return h;
}

/** Grid mesh shared by the physics trimesh and the rendered ground. */
export function buildTerrainMesh() {
  const nx = (TERRAIN.maxX - TERRAIN.minX) / TERRAIN.cell + 1;
  const nz = (TERRAIN.maxZ - TERRAIN.minZ) / TERRAIN.cell + 1;
  const positions = new Float32Array(nx * nz * 3);
  const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let p = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = TERRAIN.minX + i * TERRAIN.cell, z = TERRAIN.minZ + j * TERRAIN.cell;
      positions[p++] = x; positions[p++] = terrainHeight(x, z); positions[p++] = z;
    }
  }
  p = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      indices[p++] = a; indices[p++] = c; indices[p++] = b;
      indices[p++] = b; indices[p++] = c; indices[p++] = d;
    }
  }
  return { positions, indices, nx, nz };
}
