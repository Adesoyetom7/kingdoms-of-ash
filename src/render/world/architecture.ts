import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, TorusGeometry, Vector2, Vector3 } from 'three';
import { houseSegments, stairTreads } from '../../level/colliders';
import { terrainHeight } from '../../level/terrain';
import type { StructureOf } from '../../level/types';
import { rng } from '../../sim/math';
import { block, L, rock, type Batch, type Look } from './batch';

/** Repeatable noise per structure, so a ruin breaks the same way on every load. */
const chip = (i: number, s: number) => Math.abs(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1;
const place = (s: { x: number; z: number; yaw: number }, along: number, out = 0): [number, number] => [s.x + Math.cos(s.yaw) * along + Math.sin(s.yaw) * out, s.z - Math.sin(s.yaw) * along + Math.cos(s.yaw) * out];

/** Royal walls are coursed stone with a carved frieze, buttresses and battlements; field walls are rough and low. */
export function wall(b: Batch, s: StructureOf<'wall'>) {
  const y = (s.y ?? terrainHeight(s.x, s.z)) - 0.5, royal = s.h > 4, n = Math.max(3, Math.round(s.len / (royal ? 1.15 : 0.7))), w = s.len / n, seed = s.x * 1.7 + s.z;
  for (let i = 0; i < n; i++) {
    const o = (i + 0.5) * w - s.len / 2, [x, z] = place(s, o), swell = 0.5 + 0.5 * Math.sin(i * 0.9 + seed), bite = Math.min(0.85, s.ruin * (0.25 + 0.9 * swell + 0.45 * chip(i, seed)));
    const cut = bite < 0.32 ? 0 : bite * 0.75, h = Math.max(0.6, Math.round(((s.h + 0.5) * (1 - cut)) / 0.42) * 0.42);
    b.add(block(w + 0.02, h, s.thick * (cut ? 0.92 + chip(i, 3) * 0.12 : 1), royal ? 0.08 : 0.16, 1.4), royal ? L.stone : L.rough, { x, y, z, yaw: s.yaw }, royal ? 0.05 : 0.16, y + 0.4);
    if (!royal) continue;
    for (const f of [1, -1]) {
      const t = s.thick / 2, [px, pz] = place(s, o, f * (t + 0.03));
      if (h > 1.6) b.add(new BoxGeometry(w + 0.02, 0.9, 0.3), L.stoneDark, { x: px, y: y + 0.7, z: pz, yaw: s.yaw }, 0, y + 0.4);
      if (h > 3.9) { b.add(new BoxGeometry(w + 0.02, 0.98, 0.16), L.relief, { x: px, y: y + 3.2, z: pz, yaw: s.yaw }); for (const k of [2.62, 3.78]) b.add(new BoxGeometry(w + 0.02, 0.16, 0.3), L.stoneDark, { x: px, y: y + k, z: pz, yaw: s.yaw }); }
      if (i % 6 === 2 && h > 2.4) { const [bx, bz] = place(s, o, f * (t + 0.18)); b.add(block(0.8, h * 0.94, 0.7, 0.35, 1.6), L.stone, { x: bx, y, z: bz, yaw: s.yaw }, 0.05, y + 0.4); }
      if (!cut) b.add(new BoxGeometry(w + 0.02, 0.3, 0.42), L.stoneDark, { x: px, y: y + h - 0.35, z: pz, yaw: s.yaw });
    }
    if (s.crest && !cut && i % 2 === 0) { b.add(new BoxGeometry(w * 0.86, 0.95, s.thick * 0.5), L.stone, { x, y: y + h + 0.45, z, yaw: s.yaw }, 0.04); b.add(new ConeGeometry(w * 0.62, 0.42, 4).rotateY(Math.PI / 4), L.stoneDark, { x, y: y + h + 1.12, z, yaw: s.yaw, s: [1, 1, 0.8] }); }
  }
  if (s.ruin > 0.35) { const r = rng(Math.floor(Math.abs(seed) * 91)); for (let i = 0; i < s.len * s.ruin * 1.6; i++) { const [x, z] = place(s, (r() - 0.5) * s.len, (r() < 0.5 ? 1 : -1) * (s.thick / 2 + r() * 1.1)); brick(b, x, z, r, royal ? 1 : 0.6); } }
}

/** A block fallen out of the masonry, half sunk. */
export function brick(b: Batch, x: number, z: number, r: () => number, k = 1) {
  const w = (0.35 + r() * 0.5) * k, h = (0.25 + r() * 0.25) * k;
  b.add(new BoxGeometry(w, h, w * (0.6 + r() * 0.3), 2, 1, 2), r() < 0.25 ? L.carved : L.stone, { x, y: terrainHeight(x, z) + h * 0.22, z, yaw: r() * 6, rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7 }, 0.08, terrainHeight(x, z) - 0.2);
}

/** Eight-sided carved tower. Broken ones end in a jagged crown. */
export function tower(b: Batch, s: StructureOf<'tower'>, r: () => number) {
  const y = terrainHeight(s.x, s.z) - 0.6, H = s.broken ? s.h * 0.62 : s.h, R = s.r * 1.06, at = { x: s.x, z: s.z, yaw: Math.PI / 8 };
  const ring = (y0: number, h: number, k: number, look: Look, k2 = k) => b.add(new CylinderGeometry(R * k2, R * k, h, 8, Math.max(1, Math.round(h / 1.6))), look, { ...at, y: y + y0 + h / 2 }, 0.04, y + 0.5);
  ring(0, 1.5, 1.16, L.stoneDark, 1.1); ring(1.4, H - 1.4, 1, L.stone, 0.9);
  for (let ty = 2.7; ty < H - 1.6; ty += 3.4) { const k = 1 - 0.1 * (ty / H); ring(ty, 1.15, k * 1.03, L.relief); ring(ty - 0.16, 0.16, k * 1.09, L.stoneDark); ring(ty + 1.15, 0.16, k * 1.09, L.stoneDark); }
  if (!s.broken) {
    ring(H - 0.1, 0.5, 0.94, L.stoneDark, 1.14); ring(H + 0.4, 0.35, 1.14, L.stone);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.add(block(R * 0.5, 0.95, 0.4, 0.2), L.stone, { x: s.x + Math.sin(a) * R * 0.95, y: y + H + 0.7, z: s.z + Math.cos(a) * R * 0.95, yaw: a }, 0.03); b.add(new ConeGeometry(R * 0.3, 0.45, 4).rotateY(Math.PI / 4), L.stoneDark, { x: s.x + Math.sin(a) * R * 0.95, y: y + H + 1.86, z: s.z + Math.cos(a) * R * 0.95, yaw: a, s: [1, 1, 0.6] }); }
  } else {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, h = (0.3 + 0.7 * Math.abs(Math.sin(i * 0.7 + s.x))) * s.h * 0.38; b.add(block(R * 0.52, h, 0.55, 0.1, 1.2), L.stone, { x: s.x + Math.sin(a) * R * 0.72, y: y + H - 0.1, z: s.z + Math.cos(a) * R * 0.72, yaw: a }, 0.06); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = s.r * (1.3 + r() * 1.3); brick(b, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, r, 1.2); }
  }
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) if (H > 5) b.add(new BoxGeometry(0.34, 1.5, 0.3), L.char, { x: s.x + Math.sin(a) * R * 0.79, y: y + H * 0.7, z: s.z + Math.cos(a) * R * 0.79, yaw: a });
}

/** Fluted column with a leafed capital, as on the sheet's reference strip. */
export function pillar(b: Batch, s: StructureOf<'pillar'>, r: () => number) {
  const y = terrainHeight(s.x, s.z) - 0.3, h = s.broken ? s.h * 0.42 : s.h, R = s.r;
  b.add(new BoxGeometry(R * 2.9, 0.6, R * 2.9), L.stoneDark, { x: s.x, y: y + 0.3, z: s.z }, 0.03, y + 0.2); b.add(new TorusGeometry(R * 1.05, 0.13, 6, 20).rotateX(Math.PI / 2), L.stone, { x: s.x, y: y + 0.68, z: s.z });
  const flute = (len: number) => { const g = new CylinderGeometry(R * 0.84, R, len, 40, 5); g.translate(0, len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 - 0.075 * (0.5 + 0.5 * Math.cos(a * 20)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } return g; };
  const g = flute(h);
  if (s.broken) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > h * 0.9) p.setY(i, p.getY(i) - 0.8 * (0.5 + 0.5 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 2 + s.x))); }
  g.computeVertexNormals(); b.add(g, { ...L.stone, kind: 'earth' }, { x: s.x, y: y + 0.6, z: s.z }, 0.03, y + 0.5);
  b.add(new CylinderGeometry(R * 1.04, R * 1.07, 0.75, 16, 1, true), L.relief, { x: s.x, y: y + 1.5, z: s.z });
  if (!s.broken) {
    const t = y + h + 0.6; b.add(new TorusGeometry(R * 0.86, 0.08, 6, 20).rotateX(Math.PI / 2), L.stoneDark, { x: s.x, y: t - 0.05, z: s.z });
    b.add(new LatheGeometry([[0.8, 0], [0.86, 0.2], [1.02, 0.45], [1.35, 0.72]].map(([a, k]) => new Vector2(a * R, k)), 16), L.stone, { x: s.x, y: t, z: s.z });
    for (const [n, h0, k] of [[8, 0.42, 0.95], [8, 0.68, 1.12]] as const) for (let i = 0; i < n; i++) { const a = ((i + (k > 1 ? 0.5 : 0)) / n) * 6.283; b.add(new ConeGeometry(R * 0.3, h0, 4), L.stone, { x: s.x + Math.sin(a) * R * k, y: t + h0 / 2, z: s.z + Math.cos(a) * R * k, yaw: a, rx: 0.32, s: [1, 1, 0.45] }); }
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(new TorusGeometry(R * 0.2, R * 0.09, 6, 12), L.stone, { x: s.x + cx * R * 1.12, y: t + 0.7, z: s.z + cz * R * 1.12, yaw: Math.atan2(cx, cz) + Math.PI / 2 });
    b.add(new BoxGeometry(R * 3, 0.26, R * 3), L.stoneDark, { x: s.x, y: t + 0.95, z: s.z }, 0.03);
  } else {
    const a = r() * 6.28;
    for (let i = 0; i < 2; i++) { const d = 1.5 + i * 1.4, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, f = flute(1.1); b.add(f, { ...L.stone, kind: 'earth' }, { x, y: terrainHeight(x, z) + R * 0.75, z, rx: Math.PI / 2, yaw: a + (i - 0.5) * 0.4 }, 0.03, terrainHeight(x, z)); }
  }
}

/** The inner faces of an opening, seen as you walk through it. */
function soffit(pts: Vector2[], depth: number) {
  const pos: number[] = [], nor: number[] = [], cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], c = pts[i + 1], n = new Vector2(c.y - a.y, a.x - c.x).normalize(); if (n.x * -(a.x + c.x) / 2 + n.y * (cy - (a.y + c.y) / 2) < 0) n.negate();
    const q = [[a, -1], [c, -1], [c, 1], [a, -1], [c, 1], [a, 1]] as const, flip = (c.x - a.x) * n.y - (c.y - a.y) * n.x > 0;
    for (const [p, z] of flip ? [...q].reverse() : q) { pos.push(p.x + n.x * 0.01, p.y + n.y * 0.01, (z * depth) / 2); nor.push(n.x, n.y, 0); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); return g;
}

const pointed = (p: Shape | Path, w: number, spring: number, foot = 0) => { // two arcs meeting at a point
  const R = w * 1.18, c = R - w / 2, rise = Math.sqrt(R * R - c * c), a = Math.atan2(rise, c);
  p.moveTo(-w / 2, foot); p.lineTo(-w / 2, spring); p.absarc(c, spring, R, Math.PI, Math.PI - a, true); p.absarc(-c, spring, R, a, 0, true); p.lineTo(w / 2, foot); p.closePath(); return spring + rise;
};
export const archRise = (w: number) => Math.sqrt((w * 1.18) ** 2 - (w * 0.68) ** 2);

/** Pointed royal arch standing in a stretch of masonry. The kingdom's signature: gates, windows and aqueducts all use it. */
export function arch(b: Batch, s: StructureOf<'arch'>, r: () => number) {
  const y = (s.y ?? terrainHeight(s.x, s.z)) - 0.5, W = s.span + s.pier * 2, seed = s.x * 3.1 + s.z, top = s.h + 0.5, spring = Math.min(top * 0.6, top - archRise(s.span) - 0.7), o = new Shape();
  o.moveTo(-W / 2, 0); o.lineTo(-W / 2, top * (1 - s.ruin * chip(1, seed) * 0.5));
  const n = Math.round(W / 0.9);
  for (let i = 0; i < n; i++) { const x0 = -W / 2 + (i / n) * W, x1 = x0 + W / n, over = Math.max(0, 1 - Math.abs((x0 + x1) / 2) / (s.span * 0.6)), hh = Math.max(spring + archRise(s.span) * over + 0.45, top - Math.round((s.ruin * top * 0.55 * chip(i + 2, seed)) / 0.45) * 0.45); o.lineTo(x0, hh); o.lineTo(x1, hh); }
  o.lineTo(W / 2, 0); o.closePath();
  const hole = new Path(); pointed(hole, s.span, spring, 0.02); o.holes.push(hole);
  const add = (g: BufferGeometry, look: Look, z0 = 0, base?: number) => { g.translate(0, 0, z0); b.add(g, look, { x: s.x, y, z: s.z, yaw: s.yaw }, 0, base); };
  add(new ExtrudeGeometry(o, { depth: s.thick, bevelEnabled: false, curveSegments: 14 }), L.stone, -s.thick / 2, y + 0.4);
  add(soffit(hole.getSpacedPoints(60), s.thick + 0.02), L.stoneDark, 0, y + 0.4);
  // Raised double moulding around the opening, a carved band on the piers, plinths at the foot.
  for (const f of [1, -1]) for (const [grow, dep, look] of [[0.62, 0.16, L.stoneDark], [0.34, 0.3, L.relief]] as const) { const m = new Shape(); pointed(m, s.span + grow * 2, spring, 0); const c = new Path(); pointed(c, s.span + 0.02, spring, 0.01); m.holes.push(c); add(new ExtrudeGeometry(m, { depth: dep, bevelEnabled: false, curveSegments: 14 }), look, f > 0 ? s.thick / 2 : -s.thick / 2 - dep, y + 0.4); }
  for (const side of [-1, 1]) {
    const [x, z] = place(s, side * (s.span / 2 + s.pier / 2));
    b.add(block(s.pier + 0.35, 1.3, s.thick + 0.5, 0.1), L.stoneDark, { x, y, z, yaw: s.yaw }, 0.04, y + 0.4); b.add(new BoxGeometry(s.pier + 0.14, 1.3, s.thick + 0.14), L.relief, { x, y: y + spring * 0.62, z, yaw: s.yaw }); for (const k of [-0.72, 0.72]) b.add(new BoxGeometry(s.pier + 0.3, 0.18, s.thick + 0.32), L.stoneDark, { x, y: y + spring * 0.62 + k, z, yaw: s.yaw });
  }
  if (!s.y && s.ruin > 0.2) for (let i = 0; i < 12 * s.ruin; i++) { const [x, z] = place(s, (r() < 0.5 ? -1 : 1) * (s.span / 2 + r() * s.pier * 1.8), (r() - 0.5) * 4); brick(b, x, z, r, 1.1); }
  if (s.glow) { const g = new Shape(); pointed(g, s.span + 0.1, spring, 0); add(new ExtrudeGeometry(g, { depth: 0.08, bevelEnabled: false, curveSegments: 14 }), L.gold, -s.thick / 2 + 0.1); for (let k = 1; k < 4; k++) b.add(new BoxGeometry(0.16, spring + archRise(s.span) * 0.8, 0.24), L.stoneDark, { x: place(s, (k / 4 - 0.5) * s.span)[0], y: y + (spring + archRise(s.span) * 0.8) / 2, z: place(s, (k / 4 - 0.5) * s.span, -s.thick / 2 + 0.26)[1], yaw: s.yaw }); }
}

/** Ragged straw hanging from the edge of a thatched roof. */
function fringe(rad: number, len: number, n: number, r: () => number) {
  const p = new Float32Array(n * 18), no = new Float32Array(n * 18); let k = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r() * 0.05, w = (7 / n) * (0.7 + r()), l = len * (0.5 + r() * 0.9), P = (q: number, d: number, y: number): [number, number, number] => [Math.sin(q) * (rad + d), y, Math.cos(q) * (rad + d)];
    const v = [P(a - w / 2, -0.1, 0.1), P(a + w / 2, -0.1, 0.1), P(a + (r() - 0.5) * 0.04, 0.05, -l)];
    for (const q of [v[0], v[2], v[1], v[0], v[1], v[2]]) { p.set(q, k); no.set([Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8], k); k += 3; }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(no, 3)); return g;
}

/** Round village house: ochre earth walls, dark painted band, timber posts, layered thatch. */
export function house(b: Batch, s: StructureOf<'house'>, r: () => number) {
  const y = terrainHeight(s.x, s.z) - 0.4;
  for (const [i, p] of houseSegments(s).entries()) {
    b.add(block(p.w + 0.08, p.h + 0.4, 0.44, 0.08, 0.6), i % 6 === 3 ? L.earthDark : L.earth, { x: p.x, y, z: p.z, yaw: p.yaw }, 0.09, y + 0.3);
    if (p.h > 1.5) { b.add(new BoxGeometry(p.w + 0.05, 0.6, 0.06), { ...L.relief, color: 0x7a4428 }, { x: p.x + Math.sin(p.yaw) * 0.21, y: y + 1.32, z: p.z + Math.cos(p.yaw) * 0.21, yaw: p.yaw }); }
    const a = p.yaw + Math.PI / 14; if (i % 2) b.beam([s.x + Math.sin(a) * (s.r + 0.28), y, s.z + Math.cos(a) * (s.r + 0.28)], [s.x + Math.sin(a) * (s.r + 0.26), y + Math.max(p.h * 0.95, 1.2), s.z + Math.cos(a) * (s.r + 0.26)], 0.075, L.wood, 0.06);
  }
  for (const side of [-1, 1]) { const a = s.yaw + side * 0.235, x = s.x + Math.sin(a) * s.r, z = s.z + Math.cos(a) * s.r; b.beam([x, y, z], [x, y + 2.6, z], 0.13, L.wood, 0.11, 7); }
  { const a = s.yaw - 0.27, c = s.yaw + 0.27; b.beam([s.x + Math.sin(a) * s.r, y + 2.55, s.z + Math.cos(a) * s.r], [s.x + Math.sin(c) * s.r, y + 2.55, s.z + Math.cos(c) * s.r], 0.12, L.wood); }
  b.add(new CylinderGeometry(s.r * 1.12, s.r * 1.2, 0.34, 24), L.rough, { x: s.x, y: y + 0.3, z: s.z }, 0.05);
  const top = y + s.h + 0.3, rr = s.r + 0.85;
  if (s.roof === 'whole') {
    for (let i = 0; i < 4; i++) {
      const R = rr * (1 - i * 0.235), R2 = Math.max(0.05, rr * (1 - (i + 1) * 0.235) * 0.92), h = 0.78 + i * 0.06, y0 = top - 0.25 + i * 0.76, g = new CylinderGeometry(R2, R, h, 40, 3, true), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getX(k), p.getZ(k)), f = 1 + 0.03 * Math.sin(a * 9 + i * 2) + 0.02 * Math.sin(a * 23); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); }
      g.computeVertexNormals(); b.add(g, i % 2 ? L.thatchDark : L.thatch, { x: s.x, y: y0 + h / 2, z: s.z }, 0.05); b.add(fringe(R, 0.34, Math.round(R * 34), r), i % 2 ? L.thatch : L.thatchDark, { x: s.x, y: y0, z: s.z });
    }
    b.add(new ConeGeometry(0.42, 0.9, 12), L.thatchDark, { x: s.x, y: top + 3.2, z: s.z }); b.add(new TorusGeometry(0.34, 0.06, 6, 14).rotateX(Math.PI / 2), L.wood, { x: s.x, y: top + 2.95, z: s.z });
    b.add(new CylinderGeometry(rr * 0.98, rr * 0.98, 0.06, 24), L.char, { x: s.x, y: top - 0.02, z: s.z });
  }
  if (s.roof === 'burnt') {
    for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + 0.2, k = r() < 0.35 ? 0.45 + r() * 0.3 : 1; b.beam([s.x + Math.sin(a) * rr, top - 0.25, s.z + Math.cos(a) * rr], [s.x + Math.sin(a) * rr * (1 - k), top - 0.25 + 2.6 * k, s.z + Math.cos(a) * rr * (1 - k)], 0.07, L.char, 0.045); }
    for (const k of [0.35, 0.68]) b.add(new TorusGeometry(rr * (1 - k), 0.04, 4, 18, 4.4).rotateX(Math.PI / 2), L.char, { x: s.x, y: top - 0.25 + 2.6 * k, z: s.z, yaw: r() * 6 });
    for (const [t0, len] of [[r() * 6, 2.0], [r() * 6, 1.1]]) b.add(new ConeGeometry(rr, 1.9, 14, 3, true, t0, len), L.thatchDark, { x: s.x, y: top + 0.5, z: s.z }, 0.22);
  }
  for (let i = 0; i < 4 + s.ruin * 9; i++) { const a = r() * 6.28, d = s.r * (0.4 + r() * 1.1); rock(b, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, 0.1 + r() * 0.2, r, L.earthDark); }
}

/** Cloth stretched between two lines, sagging in the middle and torn along the low edge. */
function sag(w: number, d: number, dip: number, seed: number) {
  const g = new BoxGeometry(w, 0.03, d, 16, 1, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, v = p.getZ(i) / d + 0.5; p.setY(i, p.getY(i) - dip * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(v * Math.PI)) + 0.03 * Math.sin(u * 19 + v * 5 + seed)); if (v > 0.99) p.setZ(i, p.getZ(i) - 0.28 * chip(Math.round(u * 16), seed)); }
  g.computeVertexNormals(); return g;
}

export function stall(b: Batch, s: StructureOf<'stall'>, r: () => number) {
  const y = terrainHeight(s.x, s.z), w = s.w, D = 1.9;
  for (const [u, v, h] of [[-1, 1, 2.35], [1, 1, 2.35], [-1, -1, 3], [1, -1, 3]]) { const [x, z] = place(s, (u * w) / 2, (v * D) / 2); b.beam([x, y - 0.3, z], [x, y + h, z], 0.07, L.wood, 0.055); }
  const [cx, cz] = place(s, 0, 0.45); b.add(new BoxGeometry(w, 0.1, 0.95, 6, 1, 2), L.wood, { x: cx, y: y + 0.92, z: cz, yaw: s.yaw }, 0.03); b.add(new BoxGeometry(w - 0.1, 0.78, 0.08), L.wood, { x: place(s, 0, 0.86)[0], y: y + 0.5, z: place(s, 0, 0.86)[1], yaw: s.yaw }, 0.03, y);
  b.add(sag(w + 0.5, D + 0.9, 0.16, s.x), r() < 0.3 ? L.clothPale : L.cloth, { x: s.x, y: y + 2.72, z: s.z, yaw: s.yaw, rx: 0.3 });
  for (let i = 0; i < 5; i++) { const [x, z] = place(s, (r() - 0.5) * w * 0.85, 0.3 + r() * 0.4), h = 0.16 + r() * 0.2; b.add(new LatheGeometry([[0, 0], [0.5, 0.05], [0.8, 0.5], [0.45, 0.9], [0.55, 1]].map(([a, k]) => new Vector2(a * h * 0.7, k * h)), 10), i % 2 ? L.clay : L.bronzeDark, { x, y: y + 0.97, z }); }
  for (let i = 0; i < 3; i++) { const [x, z] = place(s, (r() - 0.5) * w * 1.1, -0.5 - r() * 0.4); b.add(new BoxGeometry(0.6, 0.5, 0.5, 2, 2, 2), L.wood, { x, y: y + 0.22, z, yaw: r() * 6 }, 0.04, y); }
}

/** Market cloth strung overhead between two poles. */
export function drape(b: Batch, s: StructureOf<'drape'>) {
  const ends = [-1, 1].map((k) => place(s, (k * s.len) / 2)), ys = ends.map(([x, z]) => terrainHeight(x, z)), y = Math.max(...ys) + s.h;
  ends.forEach(([x, z], i) => b.beam([x, ys[i] - 0.3, z], [x, y + 0.35, z], 0.1, L.wood, 0.07));
  for (let i = 0, n = Math.round(s.len / 3.2); i < n; i++) { const u = (i + 0.5) / n, [x, z] = place(s, (u - 0.5) * s.len); if (chip(i, s.z) < 0.18) continue; b.add(sag(s.len / n - 0.25, 1.5 + chip(i, 2) * 0.7, 0.42, i + s.z), chip(i, 9) < 0.25 ? L.clothPale : L.cloth, { x, y: y - Math.sin(u * Math.PI) * 0.5, z, yaw: s.yaw, rx: (chip(i, 4) - 0.5) * 0.3 }); }
  const N = 14; for (let i = 0; i < N; i++) { const p = (u: number): [number, number, number] => { const [x, z] = place(s, (u - 0.5) * s.len); return [x, y - Math.sin(u * Math.PI) * 0.5 + 0.03, z]; }; b.beam(p(i / N), p((i + 1) / N), 0.018, L.wood, 0.018, 4); }
}

export interface Pad { x: number; y: number; z: number; r: number }
/** Where an acacia carries its flat leaf pads. Branches grow to them here; foliage.ts fills them with leaves. */
export function acaciaPads(t: { x: number; z: number; h: number; r: number }): { y: number; fork: number; pads: Pad[] } {
  const r = rng(Math.floor(Math.abs(t.x * 131 + t.z * 77)) + 5), y = terrainHeight(t.x, t.z), n = 5 + Math.floor(t.h / 2.4), pads: Pad[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r() * 0.7, d = i === 0 ? 0.3 : t.h * (0.2 + r() * 0.3); pads.push({ x: t.x + Math.sin(a) * d, y: y + t.h * (0.8 + r() * 0.2 - d / t.h * 0.2), z: t.z + Math.cos(a) * d, r: t.h * (0.17 + r() * 0.09) }); }
  return { y, fork: t.h * 0.34, pads };
}
export function acacia(b: Batch, t: { x: number; z: number; h: number; r: number }, detail = true) {
  const { y, fork, pads } = acaciaPads(t), R = t.r * 0.62, r = rng(Math.floor(Math.abs(t.x * 17 + t.z))), lean = (r() - 0.5) * 0.8;
  const top = new Vector3(t.x + lean, y + fork, t.z + (r() - 0.5) * 0.6), sides = detail ? 9 : 5;
  if (detail) for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + r(); b.beam([t.x + Math.sin(a) * R * 2.1, y - 0.25, t.z + Math.cos(a) * R * 2.1], [t.x + Math.sin(a) * R * 0.3, y + fork * 0.45, t.z + Math.cos(a) * R * 0.3], R * 0.42, L.bark, R * 0.3, 6); }
  b.beam([t.x, y - 0.4, t.z], [top.x, top.y, top.z], R, L.bark, R * 0.72, sides);
  for (const p of pads) {
    const mid = new Vector3(top.x + (p.x - top.x) * 0.45, top.y + (p.y - top.y) * 0.62, top.z + (p.z - top.z) * 0.45); if (detail) mid.add(new Vector3((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7));
    b.beam([top.x, top.y - 0.1, top.z], [mid.x, mid.y, mid.z], R * 0.46, L.bark, R * 0.28, detail ? 7 : 4); b.beam([mid.x, mid.y, mid.z], [p.x, p.y, p.z], R * 0.28, L.bark, R * 0.1, detail ? 6 : 3);
    if (detail) for (let i = 0; i < 5; i++) { const a = r() * 6.28; b.beam([mid.x + (p.x - mid.x) * 0.6, mid.y + (p.y - mid.y) * 0.6, mid.z + (p.z - mid.z) * 0.6], [p.x + Math.sin(a) * p.r * 0.8, p.y + 0.1, p.z + Math.cos(a) * p.r * 0.8], R * 0.12, L.bark, 0.012, 4); }
  }
}

/** Shallow steps laid over the ramp to the Throne Court. */
export function stairs(b: Batch, s: StructureOf<'stairs'>) {
  stairTreads(s).forEach((t, i) => b.add(new BoxGeometry(s.w, 0.5, s.run + 0.1, 10, 1, 1), i % 6 === 5 ? L.carved : L.stone, { x: s.x, y: t.y - 0.25, z: t.z }));
}
