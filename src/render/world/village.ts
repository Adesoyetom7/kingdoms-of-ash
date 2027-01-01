import { BoxGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, LatheGeometry, BufferAttribute, BufferGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { curveSegments } from '../../level/colliders';
import { noise2, terrainHeight } from '../../level/terrain';
import type { StructureOf } from '../../level/types';
import { type Batch, block, L, rock } from './batch';
import { brick } from './architecture';

/** What the people of this kingdom built with: dry stone laid in curves, packed earth over timber, clay stores under thatch, hides and thorn. */
const at = (s: { x: number; z: number; yaw: number }, along: number, out = 0): [number, number] => [s.x + Math.cos(s.yaw) * along + Math.sin(s.yaw) * out, s.z - Math.sin(s.yaw) * along + Math.cos(s.yaw) * out];

/** Courses of flat stones with no mortar, each course a hand's breadth inside the one below, and a band of slanted stones near the top. */
export function curve(b: Batch, s: StructureOf<'curve'>, r: () => number) {
  const COURSE = 0.3;
  for (const [i, p] of curveSegments(s).entries()) {
    const y = terrainHeight(p.x, p.z) - 0.35, rows = Math.max(1, Math.round((p.h + 0.35) / COURSE)), full = Math.round((s.h + 0.35) / COURSE), yaw = p.yaw;
    // A solid heart behind the courses, so no daylight shows between them.
    if (rows > 1) b.add(new BoxGeometry(p.w + 0.04, (rows - 1) * COURSE, s.thick * 0.7), L.stoneDark, { x: p.x, y: y + (rows - 1) * COURSE / 2, z: p.z, yaw }, 0.05, y + 0.3);
    for (let k = 0; k < rows; k++) {
      const band = s.h > 2.6 && k >= full - 4 && k < full - 2, th = s.thick * (1.12 - 0.24 * (k / full)), n = Math.max(1, Math.round(p.w / 0.95));
      for (let j = 0; j < n; j++) {
        const u = ((j + 0.5 + (k % 2 ? 0.25 : -0.25)) / n - 0.5) * p.w, x = p.x + Math.cos(yaw) * u, z = p.z - Math.sin(yaw) * u; if (k === rows - 1 && p.h < s.h * 0.98 && r() < 0.35) continue;
        b.add(new BoxGeometry(p.w / n + 0.05, COURSE - 0.025, th + (r() - 0.5) * 0.1), r() < 0.22 ? L.stoneDark : L.stone, { x, y: y + (k + 0.5) * COURSE, z, yaw: yaw + (r() - 0.5) * 0.03 }, 0.05, y + 0.3);
      }
      if (band) for (let j = 0; j < Math.round(p.w / 0.28); j++) { const u = ((j + 0.5) / Math.round(p.w / 0.28) - 0.5) * p.w; for (const f of [1, -1]) b.add(new BoxGeometry(0.09, 0.3, 0.1), L.stoneDark, { x: p.x + Math.cos(yaw) * u + Math.sin(yaw) * f * (th / 2 + 0.02), y: y + (k + 0.5) * COURSE, z: p.z - Math.sin(yaw) * u + Math.cos(yaw) * f * (th / 2 + 0.02), yaw, rz: k % 2 ? 0.6 : -0.6 }); }
    }
    if (s.ruin > 0.25 && (i * 7) % 5 < 5 * s.ruin) for (let j = 0; j < 3; j++) { const d = s.r + (r() < 0.5 ? -1 : 1) * (s.thick / 2 + 0.2 + r() * 1.1), a = yaw + (r() - 0.5) * 0.2; brick(b, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, r, 0.8); }
  }
}

/** Tapered, hand-smoothed, with buttresses that run up into points and the ends of the beams left showing for the next plastering. */
export function earthTower(b: Batch, s: StructureOf<'earthTower'>, r: () => number) {
  const y = terrainHeight(s.x, s.z) - 0.5, w = s.w, H = s.h, seed = s.x * 1.3 + s.z, half = (h: number) => (w / 2) * (1 - 0.34 * (h / H));
  const shell = (W: number, h: number, look: (typeof L)['earth']) => {
    const g = new CylinderGeometry(W * 0.5 * 0.7, W * 0.5, h, 28, Math.ceil(h / 0.5)), p = g.attributes.position; g.translate(0, h / 2, 0);
    for (let i = 0; i < p.count; i++) { // a square with soft corners, worn by rain
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), 0.2), run = 1 - 0.035 * noise2(a * 7 + seed, p.getY(i) * 0.3); let yy = p.getY(i);
      if (yy > h * 0.9) yy -= s.ruin * H * 0.42 * noise2(a * 1.6 + seed, 2) + 0.15 * noise2(a * 5, seed); p.setXYZ(i, x * sq * run, yy, z * sq * run);
    }
    g.computeVertexNormals(); b.add(g, look, { x: s.x, y, z: s.z, yaw: s.yaw }, 0.1, y + 0.5);
  };
  shell(w * 1.04, H, L.earth); b.add(block(w * 1.22, 0.9, w * 1.22, 0.12, 0.7), L.rough, { x: s.x, y, z: s.z, yaw: s.yaw }, 0.12, y + 0.4);
  for (let f = 0; f < 4; f++) {
    const a = s.yaw + (f * Math.PI) / 2, top = H * (1 - s.ruin * 0.4 * noise2(f + seed, 4));
    for (const u of [-0.36, 0, 0.36]) { const k = 0.52, h = top * (u ? 1.03 : 1.1), g = new CylinderGeometry(0.16, 0.3, h, 7, 6), lean = Math.atan2(half(0) - half(H), H); g.translate(0, h / 2, 0); b.add(g, L.earth, { x: s.x + Math.sin(a) * w * k + Math.cos(a) * u * w, y, z: s.z + Math.cos(a) * w * k - Math.sin(a) * u * w, yaw: a, rx: -lean }, 0.08, y + 0.5); }
    for (let row = 0, h = 2.2; h < top * 0.86; h += 1.5, row++) for (const u of [-0.24, -0.02, 0.22]) { const d = half(h) * 1.04, x = s.x + Math.sin(a) * d + Math.cos(a) * u * w * 0.85, z = s.z + Math.cos(a) * d - Math.sin(a) * u * w * 0.85; if (r() < 0.16) continue; b.beam([x - Math.sin(a) * 0.2, y + h, z - Math.cos(a) * 0.2], [x + Math.sin(a) * (0.42 + r() * 0.25), y + h + 0.03, z + Math.cos(a) * (0.42 + r() * 0.25)], 0.055, L.wood, 0.045, 5); }
  }
  for (const f of [0, 2]) { const a = s.yaw + (f * Math.PI) / 2, d = half(H * 0.55) * 1.0; b.add(new BoxGeometry(0.42, 0.85, 0.2), L.char, { x: s.x + Math.sin(a) * d, y: y + H * 0.6, z: s.z + Math.cos(a) * d, yaw: a }); }
  for (let i = 0; i < 10 * s.ruin + 2; i++) { const a = r() * 6.28, d = w * (0.62 + r() * 0.5), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; rock(b, x, z, 0.2 + r() * 0.35, r, L.earth); }
}

/** A clay pot the height of a man, on stone feet, with its thatch cap. Every household kept its year's millet in one. */
export function granary(b: Batch, s: StructureOf<'granary'>, r: () => number) {
  const y = terrainHeight(s.x, s.z), h = s.h, R = h * 0.36, tip = s.fallen ? 1.42 : 0;
  const body = new LatheGeometry([[0.62, 0], [0.86, 0.1], [1, 0.32], [0.98, 0.58], [0.82, 0.82], [0.62, 0.94], [0.55, 1]].map(([a, k]) => new Vector2(a * R, k * h * 0.78)), 22);
  const cap = new ConeGeometry(R * 1.35, h * 0.42, 20, 3), cp = cap.attributes.position; for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getX(i), cp.getZ(i)); cp.setY(i, cp.getY(i) - 0.06 * (0.5 + 0.5 * Math.sin(a * 11))); } cap.computeVertexNormals();
  const ribs = [0.3, 0.62].map((k) => new TorusGeometry(R * (k < 0.5 ? 1.0 : 0.96), 0.035, 5, 22).rotateX(Math.PI / 2).translate(0, k * h * 0.78, 0));
  if (s.fallen) {
    for (const g of [body, ...ribs]) b.add(g, L.clay, { x: s.x, y: y + R * 0.8, z: s.z, yaw: s.yaw, rx: tip }, 0.05, y); const x = s.x + Math.sin(s.yaw + 0.5) * h * 0.95, z = s.z + Math.cos(s.yaw + 0.5) * h * 0.95; b.add(cap, L.thatchDark, { x, y: terrainHeight(x, z) + 0.3, z, yaw: 2, rx: 0.5 }, 0.05);
    for (let i = 0; i < 6; i++) { const a = s.yaw + (r() - 0.5) * 1.6, d = h * (0.6 + r() * 0.6), px = s.x + Math.sin(a) * d, pz = s.z + Math.cos(a) * d; b.add(new SphereGeometry(0.22 + r() * 0.15, 7, 4, 0, 3, 0.6, 1), L.clay, { x: px, y: terrainHeight(px, pz) + 0.02, z: pz, yaw: r() * 6, rx: r() }); } return;
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + s.yaw; rock(b, s.x + Math.sin(a) * R * 0.66, s.z + Math.cos(a) * R * 0.66, 0.26, r, L.stone, y + 0.05); }
  b.add(body, L.clay, { x: s.x, y: y + 0.38, z: s.z, yaw: s.yaw }, 0.04, y + 0.2); for (const g of ribs) b.add(g, L.earthDark, { x: s.x, y: y + 0.38, z: s.z });
  b.add(new BoxGeometry(0.42, 0.5, 0.12), L.wood, { x: s.x + Math.sin(s.yaw) * R * 0.93, y: y + 0.38 + h * 0.5, z: s.z + Math.cos(s.yaw) * R * 0.93, yaw: s.yaw }); b.add(cap, L.thatch, { x: s.x, y: y + 0.38 + h * 0.96, z: s.z, rz: (r() - 0.5) * 0.14 }, 0.05);
  b.add(new ConeGeometry(R * 1.42, h * 0.16, 20, 1, true), L.thatchDark, { x: s.x, y: y + 0.38 + h * 0.8, z: s.z }, 0.04);
}

/** Split poles lashed together, no two the same height. */
export function palisade(b: Batch, s: StructureOf<'palisade'>, r: () => number) {
  const n = Math.round(s.len / 0.24), rail = [0.35, 0.78];
  for (let i = 0; i < n; i++) { if (r() < 0.06) continue; const u = ((i + 0.5) / n - 0.5) * s.len, [x, z] = at(s, u, (r() - 0.5) * 0.08), y = terrainHeight(x, z), h = s.h * (0.82 + r() * 0.3) * (r() < 0.08 ? 0.5 : 1), t = (r() - 0.5) * 0.16; b.beam([x, y - 0.3, z], [x + t, y + h, z + (r() - 0.5) * 0.12], 0.085 + r() * 0.03, r() < 0.3 ? L.char : L.wood, 0.035, 6); }
  for (const k of rail) { const [x0, z0] = at(s, -s.len / 2, 0.11), [x1, z1] = at(s, s.len / 2, 0.11); b.beam([x0, terrainHeight(x0, z0) + s.h * k, z0], [x1, terrainHeight(x1, z1) + s.h * k, z1], 0.05, L.wood, 0.04, 5); }
}

/** Two crossed pairs of poles, a ridge, and a hide that sags between them. Open towards `yaw`. */
export function tent(b: Batch, s: StructureOf<'tent'>, r: () => number) {
  const y = terrainHeight(s.x, s.z), k = s.s, W = 1.45 * k, H = 2.05 * k, D = 2.9 * k, A = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = at(s, u, v); return [x, (h < 0.02 ? terrainHeight(x, z) : y) + h, z]; };
  for (const v of [-D / 2, D / 2]) for (const q of [-1, 1]) b.beam(A(q * W, -0.1, v), A(-q * 0.2, H + 0.38, v), 0.05, L.wood, 0.035, 6); b.beam(A(0, H, -D / 2 - 0.3), A(0, H, D / 2 + 0.3), 0.05, L.wood, 0.04, 6);
  const N = 12, M = 8, pos: number[] = []; // the hide, ridge to ground on both sides, closed at the back
  const P = (i: number, j: number) => { const u = (i / N) * 2 - 1, v = j / M - 0.5, a = Math.abs(u), sag = 0.16 * k * Math.sin(Math.PI * a) * (0.7 + 0.5 * Math.cos(v * 6.28)) + 0.07 * k * noise2(u * 3 + s.x, v * 4); return A(Math.sign(u) * W * a * (1 + 0.06 * Math.sin(j * 2.1)), Math.max(0.06, H * (1 - a) - sag + (a < 0.01 ? 0.05 : 0)), v * D); };
  const quad = (a: number[], c: number[], d: number[], e: number[]) => pos.push(...a, ...c, ...d, ...a, ...d, ...e, ...a, ...d, ...c, ...a, ...e, ...d);
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)); for (let i = 0; i < N; i++) { const a = P(i, 0), c = P(i + 1, 0); quad([a[0], terrainHeight(a[0], a[2]), a[2]], a, c, [c[0], terrainHeight(c[0], c[2]), c[2]]); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); b.add(g, { color: r() < 0.5 ? 0x6b5540 : 0x77624a, kind: 'earth', rough: 0.9 });
  for (const v of [-0.3, 0.1, 0.42]) for (const q of [-1, 1]) { const e = A(q * (W + 0.45), 0, v * D); b.beam(A(q * W * 0.96, 0.14, v * D), e, 0.012, L.wood, 0.012, 4); b.beam([e[0], e[1] - 0.15, e[2]], [e[0], e[1] + 0.14, e[2]], 0.03, L.wood, 0.02, 4); }
  const [mx, mz] = at(s, 0, 0.1); b.add(new BoxGeometry(1.1 * k, 0.07, 1.9 * k, 4, 1, 6), L.clothPale, { x: mx, y: y + 0.05, z: mz, yaw: s.yaw + 0.08 }, 0.05); b.add(new CylinderGeometry(0.13, 0.13, 0.85 * k, 9).rotateZ(Math.PI / 2), L.cloth, { x: at(s, 0, -0.75 * k)[0], y: y + 0.18, z: at(s, 0, -0.75 * k)[1], yaw: s.yaw });
}

/** Two forked posts and a beam, with cord, dried meat and hides, or a hanging gourd. */
export function rack(b: Batch, s: StructureOf<'rack'>, r: () => number) {
  const e = [-1, 1].map((k) => at(s, (k * s.w) / 2)), top = Math.max(...e.map(([x, z]) => terrainHeight(x, z))) + s.h;
  for (const [x, z] of e) { const y = terrainHeight(x, z); b.beam([x, y - 0.3, z], [x, top, z], 0.065, L.wood, 0.05, 6); for (const q of [-1, 1]) b.beam([x, top - 0.12, z], [x + Math.sin(s.yaw) * q * 0.14, top + 0.16, z + Math.cos(s.yaw) * q * 0.14], 0.035, L.wood, 0.02, 5); }
  b.beam([at(s, -s.w / 2 - 0.25)[0], top, at(s, -s.w / 2 - 0.25)[1]], [at(s, s.w / 2 + 0.25)[0], top + 0.04, at(s, s.w / 2 + 0.25)[1]], 0.05, L.wood, 0.045, 6); if (s.h > 2.2) return;
  for (let i = 0; i < 5; i++) { const [x, z] = at(s, (i / 4 - 0.5) * s.w * 0.8), l = 0.4 + r() * 0.5; b.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0.03, -l / 2, 0.02), new Vector3(0, -l, 0)]), 4, 0.05 + r() * 0.05, 5), i % 2 ? L.cloth : { color: 0x5c4030, kind: 'earth' }, { x, y: top - 0.03, z, yaw: r() * 6, s: [1, 1, 0.4] }, 0.03); }
}
