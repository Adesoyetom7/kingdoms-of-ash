import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part } from './bodyMesh';
import type { Kind } from './clips';
import type { BoneName } from './skeleton';

export const INK = {
  skinAde: 0x4b2b1b, skinAsh: 0x4a4441, skinGuardian: 0x3a2a22, indigo: 0x27315c, indigoDeep: 0x171d3a, ochre: 0xa8702c, bone: 0xc9b896,
  bronze: 0xb07a3c, bronzeDark: 0x6e4a26, leather: 0x3a2417, oxblood: 0x5a1d18, ash: 0x6b6560, iron: 0x8f8d8a, char: 0x1d1a19, hair: 0x15100e, gold: 0xd9a441, coral: 0xa93a22,
};
const METAL = { metal: 0.85, rough: 0.42 };
/** Metal values above this mark glowing surfaces: eye slits, corruption, forge-hot edges. */
export const GLOW = 2;

export interface ClothSpec {
  bone: BoneName;
  left: [number, number, number]; right: [number, number, number];
  length: number; flare: number; cols: number; rows: number;
  pattern?: 'adire' | 'tatter' | 'royal';
  /** A painted panel with its own torn edge, instead of a drawn pattern. */
  texture?: string;
  /** Outward direction in the bone frame, so the cloth hangs off the body instead of into it. */
  out: [number, number, number];
}
export interface Outfit {
  body: Part[];
  rigid: { bone: BoneName; geo: BufferGeometry }[];
  weapon: BufferGeometry;
  /** Blade root and tip along the hand's +Z, for trails and sparks. */
  blade: [number, number];
  cloth: ClothSpec[];
  glow: number;
}

export function paint(geo: BufferGeometry, color: number, rough = 0.7, metal = 0): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, c = new Color(color);
  const col = new Float32Array(n * 3), mr = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mr.set([rough, metal], i * 2); }
  g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('aMR', new BufferAttribute(mr, 2));
  g.deleteAttribute('uv');
  return g;
}
type T = { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] };
function put(geo: BufferGeometry, color: number, t: T = {}, rough = 0.7, metal = 0) {
  const g = paint(geo, color, rough, metal);
  if (t.s) g.scale(...t.s);
  if (t.r) { g.rotateX(t.r[0]); g.rotateY(t.r[1]); g.rotateZ(t.r[2]); }
  if (t.p) g.translate(...t.p);
  return g;
}
const metal = (g: BufferGeometry, color: number, t: T = {}) => put(g, color, t, METAL.rough, METAL.metal);
const join = (gs: BufferGeometry[]) => mergeGeometries(gs)!;

/** Blade outlines are drawn as (half-width, along) pairs, then extruded with a bevelled edge. */
function bladeGeo(outline: [number, number][], thick: number, color: number, back?: [number, number][]) {
  const s = new Shape();
  outline.forEach(([w, l], i) => (i ? s.lineTo(w, l) : s.moveTo(w, l)));
  (back ?? outline.map(([w, l]) => [-w, l] as [number, number])).slice().reverse().forEach(([w, l]) => s.lineTo(w, l));
  const g = new ExtrudeGeometry(s, { depth: thick * 0.3, bevelEnabled: true, bevelThickness: thick * 0.5, bevelSize: thick * 1.2, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -thick * 0.15);
  g.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)));
  return put(g, color, {}, 0.3, 0.92);
}
const along = (g: BufferGeometry) => g.rotateX(Math.PI / 2);
const GRIP: [number, number, number] = [0, -0.075, 0];
const atGrip = (g: BufferGeometry) => g.translate(...GRIP);

function weaponAde() {
  // A broad leaf blade: the crown prince's sword, with three gold inlays on a dark fuller.
  return atGrip(join([
    bladeGeo([[0.018, 0.09], [0.024, 0.3], [0.046, 0.62], [0.05, 0.74], [0.036, 0.88], [0.004, 1.0]], 0.013, INK.iron),
    put(new BoxGeometry(0.02, 0.012, 0.62), INK.char, { p: [0, 0, 0.42] }, 0.5, 0.6),
    ...[0.3, 0.46, 0.62].map((z) => metal(new CylinderGeometry(0.014, 0.014, 0.026, 8).rotateZ(Math.PI / 2), INK.gold, { p: [0, 0, z] })),
    metal(along(new CylinderGeometry(0.03, 0.045, 0.045, 10)), INK.bronze, { p: [0, 0, 0.085], s: [0.7, 1.7, 1] }),
    put(along(new CylinderGeometry(0.016, 0.018, 0.22, 8)), INK.leather, { p: [0, 0, -0.03] }),
    metal(new SphereGeometry(0.032, 10, 8), INK.bronze, { p: [0, 0, -0.155] }),
  ]));
}
function weaponSoldier() {
  return atGrip(join([
    bladeGeo([[0.02, 0.08], [0.018, 0.3], [0.03, 0.55], [0.075, 0.76], [0.07, 0.86], [0.02, 0.93]], 0.011, 0x6f6a66, [[-0.02, 0.08], [-0.026, 0.3], [-0.022, 0.55], [0.012, 0.76], [0.02, 0.86], [0.02, 0.93]]),
    metal(along(new CylinderGeometry(0.035, 0.035, 0.03, 8)), INK.bronzeDark, { p: [0, 0, 0.075] }),
    put(along(new CylinderGeometry(0.016, 0.016, 0.2, 7)), INK.leather, { p: [0, 0, -0.03] }),
  ]));
}
function weaponBrute() {
  // A torn-off pillar capital, still wearing its bronze bands.
  return atGrip(join([
    put(along(new CylinderGeometry(0.026, 0.03, 1.15, 8)), INK.leather, { p: [0, 0, 0.32] }),
    put(along(new CylinderGeometry(0.17, 0.12, 0.42, 9)), 0x5e564d, { p: [0, 0, 0.98] }, 0.95),
    put(new BoxGeometry(0.34, 0.34, 0.09), 0x6a6157, { p: [0, 0, 1.2], r: [0, 0, 0.3] }, 0.95),
    ...[0.84, 1.08].map((z) => metal(new TorusGeometry(0.155, 0.02, 6, 16), INK.bronzeDark, { p: [0, 0, z] })),
    ...[0, 1.6, 3.2, 4.8].map((a) => put(new ConeGeometry(0.03, 0.16, 5), INK.char, { r: [0, 0, a - Math.PI / 2], p: [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.96] }, 0.4, 0.7)),
  ]));
}
function weaponGuardian() {
  return atGrip(join([
    bladeGeo([[0.028, 0.14], [0.034, 0.5], [0.044, 0.95], [0.056, 1.12], [0.04, 1.28], [0.004, 1.42]], 0.015, 0x9a948c),
    put(new BoxGeometry(0.022, 0.016, 0.86), INK.oxblood, { p: [0, 0, 0.62] }, 0.4, GLOW),
    metal(new TorusGeometry(0.075, 0.016, 6, 18).rotateY(Math.PI / 2), INK.gold, { p: [0, 0, 0.13] }),
    metal(new BoxGeometry(0.03, 0.3, 0.035), INK.bronze, { p: [0, 0, 0.08] }),
    put(along(new CylinderGeometry(0.018, 0.02, 0.34, 8)), INK.oxblood, { p: [0, 0, -0.09] }),
    metal(new ConeGeometry(0.035, 0.08, 6).rotateX(-Math.PI / 2), INK.gold, { p: [0, 0, -0.29] }),
  ]));
}

// ---- Bodies ---------------------------------------------------------------------------------------------------
interface Flesh { skin: number; top: number; trouser: number; boot: number; m: number; topCover: number; rough?: number }
/** `m` scales muscle. The same function makes Ade lean and the Brute monstrous. */
function flesh({ skin, top, trouser, boot, m, topCover, rough = 0.62 }: Flesh): Part[] {
  const out: Part[] = [
    { bone: 'hips', a: [0.05, -0.01, 0], b: [-0.05, -0.01, 0], ra: 0.115 * m, rb: 0.115 * m, color: trouser, rough: 0.9 },
    { bone: 'spine', a: [0.02, 0.02, 0], b: [-0.02, 0.18, 0.005], ra: 0.125 * m, rb: 0.13 * m, color: topCover > 0.5 ? top : skin, rough: 0.8, flat: 0.82 },
    { bone: 'chest', a: [0.085, 0.13, 0], b: [-0.085, 0.13, 0], ra: 0.122 * m, rb: 0.122 * m, color: top, rough: 0.85, flat: 0.84 },
    { bone: 'chest', a: [0.04, 0.02, 0], b: [-0.04, 0.02, 0], ra: 0.122 * m, rb: 0.122 * m, color: top, rough: 0.85, flat: 0.8 },
    { bone: 'chest', a: [0.15, 0.215, -0.01], b: [-0.15, 0.215, -0.01], ra: 0.074 * m, rb: 0.074 * m, color: topCover > 0.8 ? top : skin, rough },
    { bone: 'neck', a: [0, -0.04, -0.005], b: [0, 0.09, 0.008], ra: 0.074 * m, rb: 0.06 * m, color: skin, rough },
    { bone: 'head', a: [0, 0.12, -0.012], b: [0, 0.145, 0.004], ra: 0.098, rb: 0.094, color: skin, rough, k: 0.02 },
    { bone: 'head', a: [0, 0.05, 0.036], b: [0, 0.032, 0.056], ra: 0.057, rb: 0.04, color: skin, rough, k: 0.03 },
    { bone: 'head', a: [0, 0.118, 0.092], b: [0, 0.082, 0.112], ra: 0.013, rb: 0.02, color: skin, rough, k: 0.014 },
    { bone: 'head', a: [0.04, 0.138, 0.08], b: [-0.04, 0.138, 0.08], ra: 0.02, rb: 0.02, color: skin, rough, k: 0.02 },
  ];
  for (const s of ['L', 'R'] as const) {
    out.push(
      { bone: `arm${s}`, a: [0, 0, 0], b: [0, -0.06, 0], ra: 0.07 * m, rb: 0.062 * m, color: skin, rough },
      { bone: `arm${s}`, a: [0, -0.09, 0.008], b: [0, -0.26, 0], ra: 0.053 * m, rb: 0.041 * m, color: skin, rough },
      { bone: `fore${s}`, a: [0, -0.02, 0], b: [0, -0.24, 0], ra: 0.046 * m, rb: 0.031 * m, color: skin, rough },
      { bone: `hand${s}`, a: [0, -0.02, 0], b: [0, -0.085, 0.004], ra: 0.029, rb: 0.036, color: skin, rough, k: 0.02 },
      { bone: `hand${s}`, a: [0, -0.06, 0.03], b: [0, -0.095, 0.03], ra: 0.017, rb: 0.014, color: skin, rough, k: 0.02 },
      { bone: `leg${s}`, a: [0, -0.02, 0], b: [0, -0.4, 0], ra: 0.1 * m, rb: 0.068 * m, color: trouser, rough: 0.92 },
      { bone: `shin${s}`, a: [0, 0, 0.004], b: [0, -0.16, -0.012], ra: 0.066 * m, rb: 0.066 * m, color: trouser, rough: 0.92 },
      { bone: `shin${s}`, a: [0, -0.2, -0.006], b: [0, -0.41, 0], ra: 0.056 * m, rb: 0.043 * m, color: boot, rough: 0.8, k: 0.02 },
      { bone: `foot${s}`, a: [0, -0.03, -0.03], b: [0, -0.042, 0.13], ra: 0.044, rb: 0.034, color: boot, rough: 0.85, k: 0.03 },
    );
  }
  return out;
}

// ---- Rigid pieces ---------------------------------------------------------------------------------------------
const both = (f: (s: 'L' | 'R', x: 1 | -1) => { bone: BoneName; geo: BufferGeometry }) => [f('L', 1), f('R', -1)];
/** Layered domed shoulder plates with a raised rim. */
const pauldron = (x: number, size: number, color: number) => join([0, 1, 2].map((i) =>
  metal(new SphereGeometry(0.105 * size, 14, 8, 0, Math.PI * 2, 0, 1.25), i % 2 ? INK.bronzeDark : color, { s: [1, 0.8, 1.05], r: [0, 0, -x * (0.25 + i * 0.4)], p: [x * (0.012 + i * 0.02), 0.02 - i * 0.042, 0] })));
const bracer = (color: number, r = 0.05, len = 0.15) => join([
  metal(new CylinderGeometry(r, r * 0.82, len, 10, 1, true), color, { p: [0, -0.15, 0] }),
  ...[-0.085, -0.215].map((y, i) => metal(new TorusGeometry(r * (i ? 0.84 : 1.02), 0.006, 5, 14).rotateX(Math.PI / 2), INK.gold, { p: [0, y, 0] })),
]);
const greave = (color: number, r = 0.062) => join([
  metal(new CylinderGeometry(r, r * 0.8, 0.24, 10, 1, true, -1.35, 2.7), color, { p: [0, -0.24, 0.004] }),
  metal(new SphereGeometry(r * 1.02, 10, 6, 0, Math.PI * 2, 0, 1.4).rotateX(Math.PI / 2), color, { p: [0, -0.02, 0.028], s: [1, 1.1, 0.7] }),
]);
const beads = (r: number, y: number, z: number, color: number, tube = 0.011) => put(new TorusGeometry(r, tube, 6, 22).rotateX(Math.PI / 2 - 0.18), color, { p: [0, y, z] }, 0.35, 0.1);
const belt = (color: number) => join([
  put(new CylinderGeometry(0.142, 0.15, 0.07, 18, 1, true), color, { p: [0, 0.055, 0], s: [1, 1, 0.86] }, 0.7),
  metal(new CylinderGeometry(0.044, 0.044, 0.02, 14).rotateX(Math.PI / 2), INK.bronze, { p: [0, 0.055, 0.128] }),
]);
/** Cast bronze war mask: long face, heavy lids, scarification ridges, ember light behind the eyes. */
function mask(color: number, crest: 'fan' | 'none' | 'crown') {
  const g = [
    metal(new SphereGeometry(0.114, 18, 14, 0, Math.PI), color, { s: [0.92, 1.28, 0.95], p: [0, 0.088, 0.018] }),
    metal(new BoxGeometry(0.018, 0.085, 0.03), color, { p: [0, 0.09, 0.122], r: [-0.12, 0, 0] }),
    metal(new BoxGeometry(0.07, 0.014, 0.022), INK.bronzeDark, { p: [0, 0.015, 0.112] }),
    ...[1, -1].flatMap((x) => [
      put(new BoxGeometry(0.044, 0.011, 0.02), 0xff6a1e, { p: [x * 0.04, 0.118, 0.107], r: [0, x * 0.3, x * 0.16] }, 0.5, GLOW),
      metal(new BoxGeometry(0.062, 0.016, 0.026), color, { p: [x * 0.042, 0.137, 0.11], r: [0, x * 0.35, x * 0.2] }),
      ...[0, 1, 2].map((i) => metal(new BoxGeometry(0.03, 0.0055, 0.012), INK.bronzeDark, { p: [x * (0.056 + i * 0.002), 0.075 - i * 0.017, 0.1 - i * 0.004], r: [0, x * 0.55, 0] })),
    ]),
  ];
  if (crest === 'fan') for (let i = -2; i <= 2; i++) g.push(metal(new ConeGeometry(0.018, 0.15 - Math.abs(i) * 0.022, 5), INK.bronzeDark, { r: [0, 0, -i * 0.3], p: [Math.sin(i * 0.3) * 0.13, 0.13 + Math.cos(i * 0.3) * 0.14, 0.03] }));
  if (crest === 'crown') {
    const pts = [[0.112, 0], [0.12, 0.03], [0.108, 0.07], [0.09, 0.15], [0.055, 0.24], [0.02, 0.3], [0, 0.31]].map(([x, y]) => new Vector2(x, y));
    g.push(metal(new LatheGeometry(pts, 18), color, { p: [0, 0.15, -0.012], r: [-0.12, 0, 0] }));
    for (const y of [0.18, 0.25, 0.33]) g.push(metal(new TorusGeometry(0.12 - (y - 0.18) * 0.26, 0.009, 5, 20).rotateX(Math.PI / 2 - 0.12), INK.gold, { p: [0, y, -0.02] }));
    for (const x of [1, -1]) g.push(metal(new TorusGeometry(0.13, 0.014, 6, 14, 2.1), INK.gold, { r: [0, 0, x > 0 ? -0.7 : 1.75], p: [x * 0.11, 0.26, -0.01] }));
  }
  return join(g);
}
/** Ade's locs, tied back and falling to the shoulder blades, with a few bronze cuffs. */
function locs() {
  const g = [put(new SphereGeometry(0.104, 16, 12, 0, Math.PI * 2, 0, 1.75), INK.hair, { p: [0, 0.14, -0.012], r: [-0.24, 0, 0], s: [1, 1.03, 1.04] }, 0.95)];
  for (let i = 0; i < 22; i++) {
    const a = (i / 21 - 0.5) * 2.5, layer = i % 3, len = 0.17 + ((i * 37) % 10) * 0.011 + layer * 0.03;
    const x = Math.sin(a) * (0.09 - layer * 0.012), z = -Math.cos(a) * 0.085 - 0.02 - layer * 0.012;
    g.push(put(new CapsuleGeometry(0.0125, len, 3, 6), INK.hair, { r: [0.16, 0, x * 1.2], p: [x * 1.05, 0.1 - len / 2 + layer * 0.03, z] }, 0.95));
    if (i % 5 === 1) g.push(metal(new CylinderGeometry(0.0165, 0.0165, 0.02, 7), INK.gold, { p: [x * 1.12, 0.07 - len * 0.7, z - 0.012] }));
  }
  for (let i = 0; i < 9; i++) { const a = i * 0.7; g.push(put(new CapsuleGeometry(0.012, 0.13, 3, 6), INK.hair, { r: [1.15, Math.sin(a) * 0.5, 0], p: [Math.sin(a) * 0.05, 0.215 + Math.cos(a) * 0.012, -0.045] }, 0.95)); }
  g.push(metal(new TorusGeometry(0.104, 0.0075, 6, 26).rotateX(Math.PI / 2 - 0.1), INK.gold, { p: [0, 0.162, -0.006] }));
  g.push(metal(new ConeGeometry(0.014, 0.04, 4), INK.gold, { p: [0, 0.188, 0.099], r: [-0.1, 0, 0] }));
  for (const x of [1, -1]) {
    g.push(put(new SphereGeometry(0.0115, 10, 8), 0xb3a797, { p: [x * 0.034, 0.112, 0.0815] }, 0.3), put(new SphereGeometry(0.0072, 8, 6), 0x140c08, { p: [x * 0.034, 0.111, 0.0875] }, 0.15), put(new SphereGeometry(0.0145, 10, 6, 0, Math.PI * 2, 0, 1.35), INK.skinAde, { p: [x * 0.034, 0.1125, 0.081], r: [0.5, 0, 0], s: [1.25, 1, 1] }, 0.6), put(new CapsuleGeometry(0.0042, 0.026, 2, 6), INK.hair, { r: [0, 0, Math.PI / 2 - x * 0.18], p: [x * 0.036, 0.137, 0.094] }, 0.95));
    g.push(put(new SphereGeometry(0.02, 8, 6), INK.skinAde, { p: [x * 0.099, 0.1, -0.005], s: [0.5, 1.3, 0.9] }, 0.6));
  }
  g.push(put(new SphereGeometry(0.0615, 16, 8, 0, Math.PI * 2, 1.75, 1.2), INK.hair, { p: [0, 0.047, 0.036], s: [1.02, 1.05, 1], r: [-0.32, 0, 0] }, 0.95), put(new CapsuleGeometry(0.0055, 0.03, 2, 6), INK.hair, { r: [0, 0, Math.PI / 2], p: [0, 0.066, 0.1055] }, 0.95));
  return join(g);
}
const shards = (n: number, r: number, color: number, y = 0.2) => join(Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 3.4 - 1.7 + Math.PI;
  return put(new ConeGeometry(0.035 + (i % 3) * 0.012, 0.18 + ((i * 5) % 4) * 0.05, 5), color, { r: [Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9], p: [Math.sin(a) * r, y + 0.05, Math.cos(a) * r * 0.8] }, 0.95);
}));

export function createOutfit(kind: Kind): Outfit {
  if (kind === 'straggler' || kind === 'commander') return createOutfit('soldier'); if (kind === 'general') return createOutfit('guardian');
  switch (kind) {
    case 'ade': return {
      body: [
        ...flesh({ skin: INK.skinAde, top: INK.indigo, trouser: 0x2b2522, boot: INK.leather, m: 1.05, topCover: 0.7 }),
        { bone: 'hips', a: [0.05, -0.08, 0], b: [-0.05, -0.08, 0], ra: 0.128, rb: 0.128, color: INK.indigoDeep, rough: 0.95 },
        { bone: 'legL', a: [0.005, -0.04, 0], b: [0.01, -0.26, 0], ra: 0.106, rb: 0.096, color: INK.indigoDeep, rough: 0.95 },
        { bone: 'legR', a: [-0.005, -0.04, 0], b: [-0.01, -0.26, 0], ra: 0.106, rb: 0.096, color: INK.indigoDeep, rough: 0.95 },
      ],
      rigid: [
        { bone: 'head', geo: locs() },
        { bone: 'armL', geo: pauldron(1, 1, INK.bronze) },
        ...both((s) => ({ bone: `fore${s}`, geo: bracer(INK.bronze) })),
        ...both((s) => ({ bone: `shin${s}`, geo: greave(INK.bronzeDark) })),
        { bone: 'hips', geo: belt(INK.leather) },
        { bone: 'chest', geo: join([
          beads(0.085, 0.262, 0.008, INK.coral), beads(0.105, 0.24, 0.014, INK.gold, 0.008), beads(0.122, 0.215, 0.02, INK.coral, 0.009),
          put(new CylinderGeometry(0.165, 0.158, 0.035, 20, 1, true), INK.leather, { r: [0, 0, 0.72], p: [0, 0.09, 0], s: [1, 1, 0.8] }, 0.8),
        ]) },
      ],
      weapon: weaponAde(), blade: [0.12, 1.0], glow: 0,
      cloth: [
        { bone: 'chest', left: [0.21, 0.235, -0.07], right: [-0.12, 0.24, -0.085], length: 0.98, flare: 1.7, cols: 7, rows: 10, pattern: 'adire', out: [0, 0, -1] },
        { bone: 'hips', left: [0.095, 0.03, 0.13], right: [-0.095, 0.03, 0.13], length: 0.6, flare: 1.15, cols: 4, rows: 6, pattern: 'adire', out: [0, 0, 1] },
      ],
    };
    case 'soldier': return {
      body: flesh({ skin: INK.skinAsh, top: 0x3b332d, trouser: 0x35302c, boot: 0x2c2622, m: 1.02, topCover: 0.6, rough: 0.95 }),
      rigid: [
        { bone: 'head', geo: join([mask(INK.bronzeDark, 'fan'), put(new SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, 1.7), 0x3a2f28, { p: [0, 0.13, -0.014] }, 0.8, 0.5)]) },
        { bone: 'armR', geo: pauldron(-1, 0.95, INK.bronzeDark) },
        ...both((s) => ({ bone: `fore${s}`, geo: bracer(INK.bronzeDark) })),
        { bone: 'shinL', geo: greave(INK.bronzeDark) },
        { bone: 'hips', geo: belt(INK.char) },
        { bone: 'chest', geo: join([0, 1, 2].map((i) => metal(new CylinderGeometry(0.168 - i * 0.004, 0.166 - i * 0.004, 0.056, 18, 1, true, -1.3, 2.6), i % 2 ? INK.bronzeDark : 0x7a5833, { p: [0, 0.15 - i * 0.062, 0.004], s: [1, 1, 0.82] }))) },
      ],
      weapon: weaponSoldier(), blade: [0.12, 0.93], glow: 0.7,
      cloth: [
        { bone: 'hips', left: [0.1, 0.04, 0.13], right: [-0.1, 0.04, 0.13], length: 0.58, flare: 1.1, cols: 4, rows: 6, pattern: 'tatter', out: [0, 0, 1] },
        { bone: 'hips', left: [0.12, 0.04, -0.12], right: [-0.12, 0.04, -0.12], length: 0.66, flare: 1.2, cols: 4, rows: 6, pattern: 'tatter', out: [0, 0, -1] },
      ],
    };
    case 'brute': return {
      body: [
        ...flesh({ skin: 0x45403d, top: 0x45403d, trouser: 0x2f2926, boot: 0x2a2522, m: 1.36, topCover: 0.2, rough: 0.97 }),
        { bone: 'spine', a: [0, 0.03, 0.05], b: [0, 0.14, 0.05], ra: 0.17, rb: 0.17, color: 0x4a4440, rough: 0.97 },
        { bone: 'chest', a: [0.1, 0.24, -0.1], b: [-0.13, 0.27, -0.1], ra: 0.13, rb: 0.17, color: 0x3a3532, rough: 0.98 },
        { bone: 'armR', a: [0, -0.02, 0], b: [0, -0.24, 0], ra: 0.13, rb: 0.085, color: 0x3a3532, rough: 0.98 },
        { bone: 'foreR', a: [0, -0.03, 0], b: [0, -0.22, 0], ra: 0.085, rb: 0.07, color: 0x3a3532, rough: 0.98 },
      ],
      rigid: [
        { bone: 'head', geo: join([mask(0x54402e, 'none'), put(new SphereGeometry(0.114, 12, 9, 0, Math.PI * 2, 0, 1.8), 0x332d2a, { p: [0, 0.128, -0.016] }, 0.97)]) },
        { bone: 'chest', geo: join([shards(7, 0.17, 0x2a2523), ...[0, 1, 2].map((i) => put(new TorusGeometry(0.2 + i * 0.012, 0.016, 5, 20).rotateX(Math.PI / 2 + 0.2), 0x4d4a48, { p: [0, 0.1 - i * 0.05, 0.01], s: [1, 1, 0.95] }, 0.55, 0.8))]) },
        { bone: 'armR', geo: shards(4, 0.1, 0x2a2523, -0.02) },
        { bone: 'foreL', geo: bracer(INK.bronzeDark, 0.068, 0.17) },
        { bone: 'hips', geo: put(new CylinderGeometry(0.19, 0.2, 0.1, 18, 1, true), INK.char, { p: [0, 0.05, 0.02] }, 0.8) },
      ],
      weapon: weaponBrute(), blade: [0.7, 1.25], glow: 1.1,
      cloth: [{ bone: 'hips', left: [0.15, 0.04, 0.2], right: [-0.15, 0.04, 0.2], length: 0.58, flare: 1.05, cols: 5, rows: 6, pattern: 'tatter', out: [0, 0, 1] }],
    };
    case 'guardian': return {
      body: [
        ...flesh({ skin: INK.skinGuardian, top: 0x3f1a17, trouser: 0x241c1a, boot: 0x241a14, m: 1.06, topCover: 0.9 }),
        { bone: 'legL', a: [0.01, -0.03, 0], b: [0.02, -0.34, 0], ra: 0.112, rb: 0.106, color: 0x3a1714, rough: 0.95 },
        { bone: 'legR', a: [-0.01, -0.03, 0], b: [-0.02, -0.34, 0], ra: 0.112, rb: 0.106, color: 0x3a1714, rough: 0.95 },
      ],
      rigid: [
        { bone: 'head', geo: mask(INK.bronze, 'crown') },
        ...both((s, x) => ({ bone: `arm${s}` as BoneName, geo: pauldron(x, 1.28, INK.bronze) })),
        ...both((s) => ({ bone: `fore${s}`, geo: bracer(INK.bronze, 0.056, 0.18) })),
        ...both((s) => ({ bone: `shin${s}`, geo: greave(INK.bronze, 0.068) })),
        { bone: 'hips', geo: belt(INK.oxblood) },
        { bone: 'chest', geo: join([
          ...[0, 1, 2, 3].map((i) => metal(new CylinderGeometry(0.176 - i * 0.005, 0.172 - i * 0.005, 0.052, 20, 1, true), i % 2 ? INK.bronzeDark : INK.bronze, { p: [0, 0.17 - i * 0.056, 0.002], s: [1, 1, 0.84] })),
          metal(new CylinderGeometry(0.05, 0.05, 0.02, 16).rotateX(Math.PI / 2), INK.gold, { p: [0, 0.12, 0.15] }),
          beads(0.1, 0.25, 0.01, INK.coral, 0.014), beads(0.125, 0.222, 0.016, INK.gold, 0.012),
        ]) },
      ],
      weapon: weaponGuardian(), blade: [0.18, 1.42], glow: 0.25,
      cloth: [
        { bone: 'chest', left: [0.2, 0.235, -0.1], right: [-0.2, 0.235, -0.1], length: 1.18, flare: 1.5, cols: 8, rows: 11, pattern: 'royal', out: [0, 0, -1] },
        { bone: 'hips', left: [0.1, 0.03, 0.135], right: [-0.1, 0.03, 0.135], length: 0.7, flare: 1.15, cols: 4, rows: 7, pattern: 'royal', out: [0, 0, 1] },
      ],
    };
  }
}
