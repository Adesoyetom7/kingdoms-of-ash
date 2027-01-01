import { centreX, dropAt, pathHalfWidth, terrainHeight } from './terrain';
import { assetColliders } from './placement';
import type { LevelDef, StructureOf } from './types';

export interface BoxCollider { shape: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; /** Leans the box: its far end (-Z, before yaw) goes up by this angle. */ tilt?: number; /** Stops characters but not the camera or sight. */ rail?: boolean }
export interface CylinderCollider { shape: 'cylinder'; x: number; y: number; z: number; r: number; hh: number }
export type ColliderDef = BoxCollider | CylinderCollider;

const HOUSE_SEGMENTS = 14;
/** Wall panels of a round house. The doorway is the missing panel facing the house's yaw. */
export function houseSegments(s: StructureOf<'house'>) {
  const out: { x: number; z: number; yaw: number; w: number; h: number }[] = [];
  for (let i = 1; i < HOUSE_SEGMENTS; i++) {
    const a = s.yaw + (i / HOUSE_SEGMENTS) * Math.PI * 2;
    const n = Math.abs(Math.sin(i * 12.9 + s.x * 3.1 + s.z)) ;
    const h = s.h * (1 - s.ruin * n);
    out.push({ x: s.x + Math.sin(a) * s.r, z: s.z + Math.cos(a) * s.r, yaw: a, w: 2 * s.r * Math.tan(Math.PI / HOUSE_SEGMENTS) + 0.12, h: Math.max(0.35, h) });
  }
  return out;
}

/** Straight pieces of a wall laid along a circle. Ruined stretches come in long, uneven dips. */
export function curveSegments(s: StructureOf<'curve'>) {
  const n = Math.max(2, Math.round((Math.abs(s.b - s.a) * s.r) / 1.5)), w = 2 * (s.r + s.thick / 2) * Math.tan(Math.abs(s.b - s.a) / n / 2) + 0.04;
  return Array.from({ length: n }, (_, i) => { const a = s.a + ((i + 0.5) / n) * (s.b - s.a), dip = Math.max(0, 0.5 + 0.5 * Math.sin(i * 0.8 + s.x + s.z * 0.7) + 0.35 * Math.sin(i * 2.3 + s.z)); return { x: s.x + Math.sin(a) * s.r, z: s.z + Math.cos(a) * s.r, yaw: a, w, h: Math.max(0.5, s.h * (1 - Math.min(0.85, s.ruin * dip * 1.15))) }; });
}

/** One tread per step, each just clear of the ramp beneath it. */
export const stairTreads = (s: StructureOf<'stairs'>) => Array.from({ length: s.n }, (_, i) => { const z = s.z - (i + 0.5) * s.run; return { z, y: Math.max(terrainHeight(s.x, z - s.run / 2), terrainHeight(s.x, z + s.run / 2)) + 0.02 }; });

export const THRONE = { dais: { w: 9, d: 5, h: 0.36, steps: 3 }, seat: { w: 2.2, d: 1.6 } } as const;

export function levelColliders(level: LevelDef): ColliderDef[] {
  const out: ColliderDef[] = [];
  const cyl = (x: number, z: number, r: number, h: number) => out.push({ shape: 'cylinder', x, y: terrainHeight(x, z) + h / 2 - 0.3, z, r, hh: h / 2 + 0.3 });
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => out.push({ shape: 'box', x, y, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw });

  for (const s of level.structures) {
    switch (s.kind) {
      case 'asset': out.push(...assetColliders(s)); break;
      case 'bound': out.push({ shape: 'box', x: s.x, y: terrainHeight(s.x, s.z) + s.h / 2, z: s.z, hx: s.len / 2, hy: s.h / 2 + 1, hz: 0.3, yaw: s.yaw, rail: true }); break;
      case 'house':
        for (const p of houseSegments(s)) box(p.x, terrainHeight(s.x, s.z) + p.h / 2 - 0.3, p.z, p.w, p.h + 0.6, 0.42, p.yaw);
        break;
      case 'wall': box(s.x, (s.y ?? terrainHeight(s.x, s.z)) + s.h / 2 - 0.3, s.z, s.len, s.h + 0.6, s.thick, s.yaw); break;
      case 'curve': for (const p of curveSegments(s)) box(p.x, terrainHeight(p.x, p.z) + p.h / 2 - 0.3, p.z, p.w, p.h + 0.6, s.thick * 1.05, p.yaw); break;
      case 'earthTower': box(s.x, terrainHeight(s.x, s.z) + s.h / 2 - 0.3, s.z, s.w * 1.06, s.h + 0.6, s.w * 1.06, s.yaw); break;
      case 'granary': cyl(s.x, s.z, s.h * (s.fallen ? 0.42 : 0.38), s.fallen ? s.h * 0.55 : s.h * 1.2); break;
      case 'palisade': box(s.x, terrainHeight(s.x, s.z) + s.h / 2 - 0.3, s.z, s.len, s.h + 0.6, 0.26, s.yaw); break;
      case 'tent': box(s.x, terrainHeight(s.x, s.z) + 0.8, s.z, 2.3 * s.s, 2.2, 2.7 * s.s, s.yaw); break;
      case 'rack': for (const k of [-1, 1]) cyl(s.x + Math.cos(s.yaw) * (s.w / 2) * k, s.z - Math.sin(s.yaw) * (s.w / 2) * k, 0.1, s.h); break;
      case 'tower': cyl(s.x, s.z, s.r * 1.08, s.h); break;
      case 'pillar': cyl(s.x, s.z, s.r * 1.15, s.broken ? s.h * 0.45 : s.h); break;
      case 'stele': box(s.x, terrainHeight(s.x, s.z) + s.h / 2, s.z, 1.0, s.h, 0.5, s.yaw); break;
      case 'rubble': cyl(s.x, s.z, s.r * 0.62, s.r * 0.7); break;
      case 'tree': cyl(s.x, s.z, s.r * (s.form === 'baobab' ? 1.4 : 0.74), s.h * 0.5); break;
      case 'cart': box(s.x, terrainHeight(s.x, s.z) + 0.6, s.z, 1.5, 1.3, 2.5, s.yaw); break;
      case 'ashfolk': cyl(s.x, s.z, 0.32, 1.2); break;
      case 'brazier': cyl(s.x, s.z, 0.42, 1.2); break;
      case 'block': box(s.x, s.y, s.z, s.w, s.h, s.d, s.yaw); break;
      case 'throne': {
        const y = terrainHeight(s.x, s.z), { dais, seat } = THRONE;
        for (let i = 0; i < dais.steps; i++) box(s.x, y + dais.h * (i + 0.5), s.z, dais.w - i * 1.3, dais.h, dais.d - i * 0.9, 0);
        box(s.x, y + 2.4, s.z - 0.8, seat.w, 4, seat.d, 0);
        break;
      }
      case 'arch': {
        const y = s.y ?? terrainHeight(s.x, s.z), o = s.span / 2 + s.pier / 2, cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        for (const k of [-1, 1]) box(s.x + cs * o * k, y + s.h / 2 - 0.3, s.z - sn * o * k, s.pier, s.h + 0.6, s.thick, s.yaw);
        box(s.x, y + s.h * 0.9, s.z, s.span, s.h * 0.2, s.thick, s.yaw);
        break;
      }
      case 'stairs': for (const t of stairTreads(s)) box(s.x, t.y - 0.25, t.z, s.w, 0.5, s.run, 0); break;
      case 'stall': box(s.x, terrainHeight(s.x, s.z) + 0.6, s.z, s.w, 1.4, 1.9, s.yaw); break;
      case 'drape': { const o = s.len / 2; for (const k of [-1, 1]) cyl(s.x + Math.cos(s.yaw) * o * k, s.z - Math.sin(s.yaw) * o * k, 0.14, s.h); break; }
      case 'banner': cyl(s.x, s.z, 0.12, s.h); break;
      default: break; // pots, spears, fire and corruption never block movement
    }
  }
  for (const i of level.interactables) {
    if (i.kind === 'winch') cyl(i.x, i.z, 0.6, 1.3);
    if (i.id === 'lore-plaque') box(i.x, terrainHeight(i.x, i.z) + 0.9, i.z, 1.2, 1.8, 0.4, -0.5);
  }
  // Unseen rails along the cliff edge, so a dodge near the drop is never a death.
  for (let z = 16; z > -238; z -= 2) {
    if (dropAt(z) < 0.02) continue;
    const x0 = centreX(z) + pathHalfWidth(z), x1 = centreX(z - 2) + pathHalfWidth(z - 2);
    out.push({ shape: 'box', x: (x0 + x1) / 2 + 0.7, y: terrainHeight(x0, z) + 1.5, z: z - 1, hx: 0.3, hy: 3, hz: Math.hypot(1, (x1 - x0) / 2) + 0.25, yaw: Math.atan2(x0 - x1, 2), rail: true });
  }
  return out;
}
