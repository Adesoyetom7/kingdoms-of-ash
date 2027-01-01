/** Analytic ground for the Fallen Homeland. Pure functions: physics, rendering and placement all sample this. */
export const TERRAIN = { minX: -112, maxX: 112, minZ: -216, maxZ: 28, cell: 1 } as const;

type Table = readonly (readonly [z: number, value: number])[];
// Tables run from the start of the region (z = 28) to the back of the court (z = -216).
const WIDTH: Table = [[28, 6], [15, 10], [4, 13], [-15, 13], [-24, 9.5], [-34, 17], [-66, 18], [-74, 12.5], [-84, 12.5], [-88, 8.5], [-114, 9], [-119, 17], [-144, 18], [-147, 7], [-158, 7], [-163, 23], [-200, 23], [-216, 20]];
const ELEVATION: Table = [[28, 0], [10, 0], [-20, 0.6], [-34, 1], [-70, 2.2], [-76.5, 3], [-90, 3.2], [-112, 5.2], [-145, 5.6], [-147, 5.6], [-158, 9.6], [-216, 9.6]];

export const RAVINE = { near: -90, far: -112.6, depth: 17 } as const;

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

export const centreX = (z: number) => (z < 0 && z > -75 ? 5 * Math.sin((-z * Math.PI) / 75) : 0);
export const pathHalfWidth = (z: number) => sample(WIDTH, z);
export const elevation = (z: number) => sample(ELEVATION, z);

/** How far the east side is an open cliff over the valley (1) rather than a rising bank (0). */
export const dropAt = (z: number) => smooth(17, 9, z) * smooth(-84, -76, z);
export const VALLEY = { floor: -15, water: -13.2 } as const;

export function terrainHeight(x: number, z: number): number {
  const off = Math.abs(x - centreX(z)) - pathHalfWidth(z);
  let h = elevation(z);
  const flat = z < -146 ? 0 : 1;
  h += (noise2(x * 0.35, z * 0.35) - 0.5) * 0.22 * flat;
  if (off > 0) {
    const ridge = noise2(x * 0.12 + 9, z * 0.12) * 5 + noise2(x * 0.4, z * 0.4) * 1.4;
    const low = z > -86 || (z < -116 && z > -146) ? 0.62 : 1, bank = h + smooth(0, 6.5, off) * (8 + ridge) * low + Math.max(0, off - 6) * 0.08;
    const k = x > centreX(z) ? dropAt(z) : 0;
    if (k > 0) {
      // A low rocky lip, a broken cliff in two shelves, the valley floor, then the next plateau.
      const lip = h + smooth(0, 0.9, off) * 0.35 + noise2(x * 0.5, z * 0.5) * 0.5 * smooth(0.4, 1.4, off), jag = noise2(z * 0.23, 4) * 2.4;
      const cliff = smooth(1.6 + jag, 4 + jag, off) * 0.55 + smooth(6 + jag, 10 + jag, off) * 0.45, floor = VALLEY.floor + noise2(x * 0.09, z * 0.09) * 4, far = smooth(70, 80, off + noise2(z * 0.05, 7) * 14) * (17 + ridge * 1.5);
      h = bank * (1 - k) + (lip * (1 - cliff) + floor * cliff + far) * k;
    } else h = bank;
  }
  const cut = smooth(RAVINE.near + 0.6, RAVINE.near - 1.4, z) * smooth(RAVINE.far - 0.6, RAVINE.far + 1.4, z);
  if (cut > 0) h = h * (1 - cut) + (-RAVINE.depth + noise2(x * 0.2, z * 0.3) * 4) * cut;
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
