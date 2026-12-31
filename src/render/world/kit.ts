import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { THRONE } from '../../level/colliders';
import { terrainHeight } from '../../level/terrain';
import type { LevelDef, Structure, StructureOf } from '../../level/types';
import { rng } from '../../sim/math';
import { buildBody } from '../character/bodyMesh';
import { pose, type PoseSpec } from '../character/pose';
import { BIND_RIG, BONES, newRig, solve } from '../character/skeleton';
import { acacia, arch, archRise, brick, drape, house, pillar, stairs, stall, tower, wall } from './architecture';
import { Batch, block, L, rock } from './batch';
import { wildTrees } from './foliage';

const ASHFOLK: Record<StructureOf<'ashfolk'>['pose'], PoseSpec> = {
  kneel: { hip: [0, -0.46, 0], spine: [0.7, 0, 0], head: [0.7, 0, 0], handL: [0.06, 1.0, 0.3], handR: [-0.06, 1.0, 0.3], palmL: [0, 1, 0.2], blade: [0, 1, 0.2], footL: [0.14, 0.03, -0.38], footR: [-0.14, 0.03, -0.38], pitchL: 0.9, pitchR: 0.9 },
  shield: { hip: [0, -0.16, 0], spine: [0.2, 0.2, 0], head: [0.1, 0, 0], handL: [0.12, 1.45, 0.45], handR: [-0.3, 1.5, 0.35], palmL: [0, 0.6, 0.8], blade: [0, 0.6, 0.8], footL: [0.14, 0, 0.3], footR: [-0.16, 0, -0.32] },
  reach: { hip: [0, -0.4, 0], spine: [0.35, -0.3, 0], head: [-0.5, 0, 0], handL: [0.12, 1.75, 0.52], handR: [-0.26, 0.42, 0.45], palmL: [0, 1, 0.3], blade: [0, 0.1, 1], footL: [0.14, 0, 0.32], footR: [-0.15, 0.04, -0.44], pitchR: 0.9 },
  cower: { hip: [0, -0.56, -0.04], spine: [1.15, 0, 0.1], head: [0.9, 0, 0], handL: [0.12, 1.5, 0.22], handR: [-0.12, 1.5, 0.22], palmL: [-0.4, 0.4, -0.6], blade: [0.4, 0.4, -0.6], footL: [0.14, 0, 0.12], footR: [-0.14, 0, 0.0] },
  stand: { hip: [0, -0.02, 0], spine: [0.3, 0, 0.05], head: [0.6, 0, 0], handL: [0.2, 1.0, 0.22], handR: [-0.2, 1.0, 0.22], palmL: [-0.5, 0, 0.8], blade: [0.5, 0, 0.8], footL: [0.1, 0, 0.05], footR: [-0.1, 0, -0.05] },
};
let folkGeo: BufferGeometry | null = null;
/** People caught mid-flight and burned to ash where they stood. Same rig as the living characters, baked. */
function ashfolk(b: Batch, s: StructureOf<'ashfolk'>, r: () => number) {
  folkGeo ??= buildBody([
    { bone: 'hips', a: [0.05, 0, 0], b: [-0.05, 0, 0], ra: 0.13, rb: 0.13, color: 0 }, { bone: 'spine', a: [0, 0, 0], b: [0, 0.2, 0], ra: 0.125, rb: 0.13, color: 0 }, { bone: 'chest', a: [0.09, 0.14, 0], b: [-0.09, 0.14, 0], ra: 0.125, rb: 0.125, color: 0, flat: 0.85 },
    { bone: 'head', a: [0, 0.12, 0], b: [0, 0.05, 0.03], ra: 0.1, rb: 0.06, color: 0 }, { bone: 'neck', a: [0, -0.02, 0], b: [0, 0.1, 0], ra: 0.06, rb: 0.055, color: 0 },
    { bone: 'hips', a: [0, -0.05, 0], b: [0, -0.4, 0.02], ra: 0.16, rb: 0.2, color: 0 },
    ...(['L', 'R'] as const).flatMap((k) => [
      { bone: `arm${k}` as const, a: [0, 0, 0] as [number, number, number], b: [0, -0.28, 0] as [number, number, number], ra: 0.065, rb: 0.042, color: 0 }, { bone: `fore${k}` as const, a: [0, 0, 0] as [number, number, number], b: [0, -0.33, 0] as [number, number, number], ra: 0.044, rb: 0.034, color: 0 },
      { bone: `leg${k}` as const, a: [0, 0, 0] as [number, number, number], b: [0, -0.42, 0] as [number, number, number], ra: 0.1, rb: 0.065, color: 0 }, { bone: `shin${k}` as const, a: [0, 0, 0] as [number, number, number], b: [0, -0.42, 0] as [number, number, number], ra: 0.064, rb: 0.045, color: 0 }, { bone: `foot${k}` as const, a: [0, -0.03, -0.02] as [number, number, number], b: [0, -0.04, 0.13] as [number, number, number], ra: 0.045, rb: 0.035, color: 0 },
    ]),
  ], 0.034);
  const rig = solve(newRig(), pose(null, ASHFOLK[s.pose])), one = new Vector3(1, 1, 1);
  const mats = BONES.map((_, i) => new Matrix4().compose(rig.pos[i], rig.quat[i], one).multiply(new Matrix4().compose(BIND_RIG.pos[i], BIND_RIG.quat[i], one).invert()));
  const g = folkGeo.clone(), p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new Vector3(), o = new Vector3(), t = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p as BufferAttribute, i); o.set(0, 0, 0);
    for (let k = 0; k < 4; k++) o.addScaledVector(t.copy(v).applyMatrix4(mats[si.getComponent(i, k)]), sw.getComponent(i, k));
    p.setXYZ(i, o.x, o.y, o.z);
  }
  g.computeVertexNormals();
  const y = terrainHeight(s.x, s.z);
  b.add(g, L.ash, { x: s.x, y: y - 0.03, z: s.z, yaw: s.yaw, s: [1, 0.96 + r() * 0.08, 1] }, 0, y);
  b.add(new SphereGeometry(0.62, 12, 5, 0, 6.3, 0, 1.57), L.ash, { x: s.x, y: y - 0.05, z: s.z, s: [1, 0.22, 1] }, 0.1);
  if (s.pose === 'shield') b.add(new SphereGeometry(0.62, 14, 6, 0, 6.3, 0, 0.75).rotateX(Math.PI / 2), L.bronzeDark, { x: s.x + Math.sin(s.yaw) * 0.42, y: y + 0.82, z: s.z + Math.cos(s.yaw) * 0.42, yaw: s.yaw, s: [0.75, 1.2, 0.5] });
}

const pot = (h: number) => new LatheGeometry([[0, 0], [0.45, 0.02], [0.78, 0.3], [0.82, 0.55], [0.5, 0.85], [0.34, 0.92], [0.44, 1], [0.36, 1], [0.28, 0.9]].map(([x, y]) => new Vector2(x * h * 0.62, y * h)), 12);

function corruption(b: Batch, s: StructureOf<'corruption'>, r: () => number) {
  for (let i = 0; i < s.r * 9; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * s.r, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, y = terrainHeight(x, z) - 0.1, h = (0.35 + r() * 1.0) * (1.25 - d / s.r) + 0.12;
    b.add(new ConeGeometry(0.05 + h * 0.13, h, 5, 2), L.rot, { x, y: y + h * 0.4, z, rx: Math.cos(a) * 0.55 * (d / s.r), rz: -Math.sin(a) * 0.55 * (d / s.r), yaw: r() * 6 }, 0.12);
    if (i % 3 === 0) b.add(new ConeGeometry(0.022, h * 0.75, 4), L.ember, { x: x + 0.05, y: y + h * 0.3, z: z + 0.05, rx: Math.cos(a) * 0.55 * (d / s.r), rz: -Math.sin(a) * 0.55 * (d / s.r) });
  }
  for (let i = 0; i < 7; i++) {
    let a = (i / 7) * 6.28 + r(), x = s.x, z = s.z;
    for (let k = 0; k < 5; k++) { const nx = x + Math.sin(a) * s.r * 0.36, nz = z + Math.cos(a) * s.r * 0.36; b.beam([x, terrainHeight(x, z) + 0.02, z], [nx, terrainHeight(nx, nz) + 0.02, nz], 0.09 - k * 0.016, L.rot, 0.075 - k * 0.014, 5); if (k < 3 && i % 2) b.beam([x, terrainHeight(x, z) + 0.085 - k * 0.012, z], [nx, terrainHeight(nx, nz) + 0.07 - k * 0.012, nz], 0.018, L.ember, 0.01, 3); x = nx; z = nz; a += (r() - 0.5) * 1.3; }
  }
}

function throne(b: Batch, s: StructureOf<'throne'>) {
  const y = terrainHeight(s.x, s.z), { dais } = THRONE;
  for (let i = 0; i < dais.steps; i++) b.add(new BoxGeometry(dais.w - i * 1.3, dais.h, dais.d - i * 0.9, 8, 1, 4), i === 1 ? L.carved : L.stone, { x: s.x, y: y + dais.h * (i + 0.5), z: s.z }, 0.04);
  const t = y + dais.h * 3, z = s.z - 0.8;
  b.add(new BoxGeometry(2.2, 0.95, 1.5), L.carved, { x: s.x, y: t + 0.45, z }); b.add(new BoxGeometry(2.4, 0.14, 1.6), L.bronze, { x: s.x, y: t + 0.98, z });
  // The back is a rayed sun-disc, split from crown to seat.
  for (const side of [-1, 1]) {
    b.add(new CylinderGeometry(1.75, 1.75, 0.34, 26, 1, false, side > 0 ? 0.05 : Math.PI + 0.05, Math.PI - 0.1).rotateX(Math.PI / 2), L.carved, { x: s.x + side * 0.12, y: t + 2.65, z: z - 0.55, rz: side * -0.045 });
    for (let i = 0; i < 6; i++) { const a = side * (0.22 + i * 0.36); if (side > 0 && (i === 1 || i === 4)) continue; b.add(new ConeGeometry(0.16, 1.15, 4), L.bronze, { x: s.x + side * 0.12 + Math.sin(a) * 2.2, y: t + 2.65 + Math.cos(a) * 2.2, z: z - 0.55, rz: -a }); }
    b.add(new BoxGeometry(0.34, 1.0, 1.5), L.stone, { x: s.x + side * 1.2, y: t + 1.35, z });
    b.add(new SphereGeometry(0.25, 10, 8), L.bronze, { x: s.x + side * 1.2, y: t + 1.98, z: z + 0.62 });
  }
  b.add(new TorusGeometry(1.1, 0.1, 6, 30).rotateY(0), L.bronze, { x: s.x, y: t + 2.65, z: z - 0.36 });
  b.add(new BoxGeometry(0.1, 3.3, 0.36), L.gold, { x: s.x, y: t + 2.6, z: z - 0.56, rz: 0.05 });
}

function structure(b: Batch, s: Structure, r: () => number) {
  const y = 'x' in s ? terrainHeight(s.x, s.z) : 0;
  switch (s.kind) {
    case 'wall': return wall(b, s);
    case 'house': return house(b, s, r);
    case 'tower': return tower(b, s, r);
    case 'pillar': return pillar(b, s, r);
    case 'tree': return acacia(b, s);
    case 'arch': return arch(b, s, r);
    case 'stall': return stall(b, s, r);
    case 'drape': return drape(b, s);
    case 'stairs': return stairs(b, s);
    case 'ashfolk': return ashfolk(b, s, r);
    case 'corruption': return corruption(b, s, r);
    case 'throne': return throne(b, s);
    case 'stele': {
      const g = block(1.0, s.h, 0.42, 0.15, 0.5), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = p.getY(i) / s.h; p.setX(i, p.getX(i) * (1 - 0.35 * k * k)); if (k > 0.98) p.setY(i, p.getY(i) + 0.35 - Math.abs(p.getX(i)) * 0.9); }
      b.add(g, L.carved, { x: s.x, y: y - 0.2, z: s.z, yaw: s.yaw, rz: s.lean }, 0.06, y);
      b.add(new TorusGeometry(0.2, 0.035, 6, 18), L.bronze, { x: s.x + Math.sin(s.yaw) * 0.2 - s.lean * s.h * 0.75, y: y + s.h * 0.78, z: s.z + Math.cos(s.yaw) * 0.2, yaw: s.yaw });
      return;
    }
    case 'rubble': for (let i = 0; i < 5 + s.r * 4; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s.r * 1.15; brick(b, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, r, 1.25); } for (let i = 0; i < 7 + s.r * 5; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s.r, k = 1 - d / s.r; rock(b, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, 0.18 + r() * 0.3 + k * 0.42, r, r() < 0.5 ? L.earth : L.stone, terrainHeight(s.x + Math.sin(a) * d, s.z + Math.cos(a) * d) + k * s.r * 0.22); } return;
    case 'cart': {
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), at = (l: number, w: number): [number, number] => [s.x + fx * l + fz * w, s.z + fz * l - fx * w];
      b.add(new BoxGeometry(1.35, 0.12, 2.1), L.wood, { x: s.x, y: y + 0.62, z: s.z, yaw: s.yaw, rz: 0.24 });
      for (const w of [-0.62, 0.62]) { const [x, z] = at(0, w); b.add(new BoxGeometry(0.08, 0.42, 2.1), L.wood, { x, y: y + 0.85 + w * 0.3, z, yaw: s.yaw, rz: 0.24 }); }
      const [wx, wz] = at(0.1, 0.86); b.add(new TorusGeometry(0.52, 0.06, 6, 18).rotateY(Math.PI / 2), L.wood, { x: wx, y: y + 0.52, z: wz, yaw: s.yaw });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; b.beam([wx - fx * Math.cos(a) * 0.5, y + 0.52 - Math.sin(a) * 0.5, wz - fz * Math.cos(a) * 0.5], [wx + fx * Math.cos(a) * 0.5, y + 0.52 + Math.sin(a) * 0.5, wz + fz * Math.cos(a) * 0.5], 0.03, L.wood); }
      const [px, pz] = at(-0.9, -1.15); b.add(new TorusGeometry(0.52, 0.06, 6, 18).rotateX(Math.PI / 2), L.wood, { x: px, y: y + 0.08, z: pz });
      for (const w of [-0.45, 0.45]) { const [ax, az] = at(1, w), [bx, bz] = at(2.5, w * 0.7); b.beam([ax, y + 0.6, az], [bx, y + 0.12, bz], 0.045, L.wood); }
      return;
    }
    case 'pots': for (let i = 0; i < s.n; i++) { const a = r() * 6.28, d = 0.25 + r() * 0.75, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, h = 0.38 + r() * 0.42, tip = r() < 0.35; b.add(pot(h), i % 3 ? L.clay : L.relief, { x, y: terrainHeight(x, z) + (tip ? h * 0.4 : -0.03), z, rx: tip ? 1.5 : 0, yaw: r() * 6 }, 0, terrainHeight(x, z)); } return;
    case 'spears': for (let i = 0; i < s.n; i++) {
      const a = r() * 6.28, d = r() * 1.1, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, y0 = terrainHeight(x, z), t = (r() - 0.5) * 0.9, u = (r() - 0.5) * 0.9, len = 1.5 + r() * 0.8, e: [number, number, number] = [x + t * len * 0.5, y0 + len, z + u * len * 0.5];
      b.beam([x, y0 - 0.2, z], e, 0.022, L.wood);
      if (i % 3 === 0) b.add(new SphereGeometry(0.4, 12, 5, 0, 6.3, 0, 0.8), L.bronzeDark, { x: x + 0.5, y: y0 + 0.02, z: z - 0.3, rx: 0.3 + r(), s: [0.8, 0.5, 1.15] });
      else b.add(new ConeGeometry(0.05, 0.3, 4), L.bronzeDark, { x: e[0], y: e[1], z: e[2], s: [1, 1, 0.35], rx: u * 0.5, rz: -t * 0.5 });
    } return;
    case 'banner': {
      const y0 = s.y ?? y; b.beam([s.x, y0 - 0.3, s.z], [s.x, y0 + s.h, s.z], 0.07, L.wood, 0.05);
      const cx = Math.cos(s.yaw) * 0.75, cz = -Math.sin(s.yaw) * 0.75;
      b.beam([s.x - cx, y0 + s.h - 0.25, s.z - cz], [s.x + cx, y0 + s.h - 0.25, s.z + cz], 0.035, L.wood);
      b.add(new ConeGeometry(0.09, 0.4, 4), L.bronze, { x: s.x, y: y0 + s.h + 0.2, z: s.z });
      return;
    }
    case 'block': {
      const causeway = s.w < 6 && s.h <= 1.1;
      b.add(new BoxGeometry(s.w, s.h, s.d, Math.ceil(s.w), Math.ceil(Math.min(12, s.h)), Math.ceil(s.d)), s.w > 18 ? L.cliff : L.stone, { x: s.x, y: s.y, z: s.z, yaw: s.yaw }, causeway ? 0.03 : 0.12);
      if (causeway && s.w > 2) for (const side of [-1, 1]) for (let i = 0; i < s.d - 0.6; i += 1.5) if (r() < 0.62) b.add(block(0.32, 0.4 + r() * 0.3, 0.7), L.carved, { x: s.x + side * (s.w / 2 - 0.16), y: s.y + s.h / 2 - 0.02, z: s.z - s.d / 2 + 0.7 + i }, 0.05);
      return;
    }
    case 'brazier': {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28; b.beam([s.x + Math.sin(a) * 0.42, y - 0.05, s.z + Math.cos(a) * 0.42], [s.x + Math.sin(a) * 0.2, y + 0.95, s.z + Math.cos(a) * 0.2], 0.035, L.bronzeDark); }
      b.add(new LatheGeometry([[0, 0], [0.24, 0.04], [0.42, 0.24], [0.46, 0.36], [0.4, 0.34]].map(([a, h]) => new Vector2(a, h)), 16), L.bronze, { x: s.x, y: y + 0.88, z: s.z });
      if (s.lit) b.add(new SphereGeometry(0.36, 10, 5, 0, 6.3, 0, 1.5), L.coal, { x: s.x, y: y + 1.1, z: s.z, s: [1, 0.35, 1] }, 0.08);
      return;
    }
    case 'fire': for (let i = 0; i < 6; i++) { const a = r() * 6.28; b.beam([s.x + Math.sin(a) * s.size * 0.7, y + 0.03, s.z + Math.cos(a) * s.size * 0.7], [s.x - Math.sin(a) * 0.2, y + 0.4 * s.size, s.z - Math.cos(a) * 0.2], 0.07, L.char, 0.05); } b.add(new SphereGeometry(s.size * 0.5, 9, 4, 0, 6.3, 0, 1.5), L.coal, { x: s.x, y: y - 0.02, z: s.z, s: [1, 0.25, 1] }, 0.1); return;
  }
}

function landmarks(b: Batch, level: LevelDef) {
  for (const i of level.interactables) {
    const y = terrainHeight(i.x, i.z);
    if (i.kind === 'shrine') {
      for (const [w, h, o] of [[2.1, 0.22, 0], [1.6, 0.22, 0.22], [1.0, 0.55, 0.44]]) b.add(new CylinderGeometry(w * 0.5, w * 0.54, h, 10), o > 0.3 ? L.carved : L.stone, { x: i.x, y: y + o + h / 2, z: i.z }, 0.03);
      b.add(new LatheGeometry([[0, 0], [0.26, 0.05], [0.46, 0.22], [0.5, 0.34], [0.44, 0.32]].map(([a, h]) => new Vector2(a, h)), 18), L.bronze, { x: i.x, y: y + 0.96, z: i.z });
      for (let k = 0; k < 5; k++) { // ancestors: tall carved posts in a half ring behind the bowl
        const a = Math.PI * (1.05 + k * 0.225) + Math.PI / 2 - 0.35, d = 1.75, x = i.x + Math.sin(a) * d, z = i.z + Math.cos(a) * d, h = 1.9 + (k === 2 ? 0.7 : (k % 2) * 0.3), y0 = terrainHeight(x, z);
        b.add(new CylinderGeometry(0.15, 0.19, h, 9), L.relief, { x, y: y0 + h / 2 - 0.1, z }, 0.03, y0);
        b.add(new SphereGeometry(0.21, 12, 9), L.earth, { x, y: y0 + h + 0.1, z, s: [0.85, 1.25, 0.9] }, 0.02);
        b.add(new TorusGeometry(0.17, 0.028, 5, 14).rotateX(Math.PI / 2), L.bronze, { x, y: y0 + h - 0.16, z });
      }
    }
    if (i.id === 'lore-plaque') { b.add(block(1.2, 1.9, 0.4, 0.1, 0.5), L.stone, { x: i.x, y: y - 0.1, z: i.z, yaw: -0.5 }, 0.06, y); b.add(new BoxGeometry(0.92, 1.15, 0.06), { ...L.bronze, kind: 'relief' }, { x: i.x + Math.sin(-0.5) * -0.2 * -1, y: y + 1.1, z: i.z + Math.cos(-0.5) * 0.2, yaw: -0.5 }); }
    if (i.kind === 'winch') {
      for (const s of [-1, 1]) b.add(block(0.24, 1.35, 0.5, 0.2, 0.5), L.wood, { x: i.x + s * 0.6, y: y - 0.1, z: i.z }, 0.03, y);
      b.add(new CylinderGeometry(0.22, 0.22, 1.1, 12).rotateZ(Math.PI / 2), L.wood, { x: i.x, y: y + 0.95, z: i.z });
      for (let k = 0; k < 4; k++) b.add(new TorusGeometry(0.235, 0.035, 5, 14).rotateY(Math.PI / 2), L.bronzeDark, { x: i.x - 0.3 + k * 0.2, y: y + 0.95, z: i.z });
      for (let k = 0; k < 3; k++) { const a = k * 1.05; b.beam([i.x + 0.8, y + 0.95 - Math.sin(a) * 0.6, i.z - Math.cos(a) * 0.6], [i.x + 0.8, y + 0.95 + Math.sin(a) * 0.6, i.z + Math.cos(a) * 0.6], 0.035, L.bronze); }
      b.beam([i.x, y + 1.1, i.z], [i.x + 3.6, y + 7.2, i.z - 2.9], 0.035, L.bronzeDark);
    }
  }
  // The palace front over the Bronze Gate: a tall pointed arch, its field filled with carving and the kingdom's sun.
  const g = level.gate, y = terrainHeight(g.x, g.z), W = g.width + 1.6, H = g.height;
  b.add(block(W, 7.4, 2.6, 0.04, 1.2), L.stone, { x: g.x, y: y + H - 0.2, z: g.z }, 0.05);
  for (const s of [1, -1]) {
    const f = new Shape(), w = g.width + 0.5, rise = archRise(w); f.moveTo(-w / 2, 0); const R = w * 1.18, k = R - w / 2, an = Math.atan2(rise, k); f.absarc(k, 0, R, Math.PI, Math.PI - an, true); f.absarc(-k, 0, R, an, 0, true); f.closePath();
    const tym = new ExtrudeGeometry(f, { depth: 0.16, bevelEnabled: false, curveSegments: 16 }); b.add(tym, L.relief, { x: g.x, y: y + H + 0.1, z: g.z + (s > 0 ? 1.28 : -1.44) });
    for (let i = 0; i < 22; i++) { const t = i / 21, side = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2, th = Math.PI - an * u, px = side * -(k + Math.cos(th) * R), py = Math.sin(th) * R; b.add(new BoxGeometry(0.62, 0.62, 0.5), i % 2 ? L.stoneDark : L.stone, { x: g.x + px, y: y + H + 0.1 + py, z: g.z + 1.42 * s, rz: side * (Math.PI - th) }); }
    b.add(new CylinderGeometry(0.85, 0.85, 0.16, 28).rotateX(Math.PI / 2), L.bronze, { x: g.x, y: y + H + 1.9, z: g.z + 1.52 * s }); b.add(new TorusGeometry(0.55, 0.05, 6, 28), L.gold, { x: g.x, y: y + H + 1.9, z: g.z + 1.62 * s });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, len = i % 2 ? 0.45 : 0.8; b.add(new ConeGeometry(0.1, len, 4), L.bronze, { x: g.x + Math.sin(a) * (0.9 + len / 2), y: y + H + 1.9 + Math.cos(a) * (0.9 + len / 2), z: g.z + 1.52 * s, rz: -a }); }
    for (const q of [-1, 1]) { b.add(block(1.0, H + 6.2, 0.9, 0.12, 2), L.stone, { x: g.x + q * (g.width / 2 + 0.75), y: y - 0.3, z: g.z + 1.4 * s }, 0.03, y); b.add(new BoxGeometry(1.06, 1.3, 0.96), L.relief, { x: g.x + q * (g.width / 2 + 0.75), y: y + 3.6, z: g.z + 1.42 * s }); }
    b.add(new BoxGeometry(W + 0.6, 0.4, 0.5), L.stoneDark, { x: g.x, y: y + H + 6.7, z: g.z + 1.35 * s });
  }
  for (let i = -3; i <= 3; i++) b.add(block(0.62, 1.1 + (i === 0 ? 0.8 : 0), 1.2, 0.2), L.stone, { x: g.x + i * 1.02, y: y + H + 7.1, z: g.z }, 0.03);
}

export function buildStatics(level: LevelDef) {
  const b = new Batch(), r = rng(41);
  for (const t of wildTrees()) acacia(b, t, false);
  for (const s of level.structures) structure(b, s, r);
  landmarks(b, level);
  return b.build();
}

/** The door itself, which moves. Bronze plates over timber, studded, with bars that show the way through. */
export function buildGate(width: number, height: number) {
  const b = new Batch(1e6), w = width, h = height;
  b.add(new BoxGeometry(w, h, 0.22, 4, 6, 1), L.wood);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
    const x = (i - 1.5) * (w / 4), y = (j - 2) * (h / 5);
    for (const s of [1, -1]) { b.add(new BoxGeometry(w / 4 - 0.12, h / 5 - 0.12, 0.08), { ...L.bronze, kind: 'relief' }, { x, y, z: s * 0.14 }); b.add(new SphereGeometry(0.07, 8, 6), L.bronze, { x: x + w / 8, y: y + h / 10, z: s * 0.16 }); }
  }
  for (const s of [1, -1]) b.add(new TorusGeometry(0.8, 0.08, 6, 26), L.bronzeDark, { z: s * 0.24, y: 0.2 });
  return b.build()[0];
}
