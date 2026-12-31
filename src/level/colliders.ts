import { terrainHeight } from './terrain';
import type { LevelDef, StructureOf } from './types';

export interface BoxCollider { shape: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }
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

export const THRONE = { dais: { w: 9, d: 5, h: 0.36, steps: 3 }, seat: { w: 2.2, d: 1.6 } } as const;

export function levelColliders(level: LevelDef): ColliderDef[] {
  const out: ColliderDef[] = [];
  const cyl = (x: number, z: number, r: number, h: number) => out.push({ shape: 'cylinder', x, y: terrainHeight(x, z) + h / 2 - 0.3, z, r, hh: h / 2 + 0.3 });
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => out.push({ shape: 'box', x, y, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw });

  for (const s of level.structures) {
    switch (s.kind) {
      case 'house':
        for (const p of houseSegments(s)) box(p.x, terrainHeight(s.x, s.z) + p.h / 2 - 0.3, p.z, p.w, p.h + 0.6, 0.42, p.yaw);
        break;
      case 'wall': box(s.x, (s.y ?? terrainHeight(s.x, s.z)) + s.h / 2 - 0.3, s.z, s.len, s.h + 0.6, s.thick, s.yaw); break;
      case 'tower': cyl(s.x, s.z, s.r * 1.08, s.h); break;
      case 'pillar': cyl(s.x, s.z, s.r * 1.15, s.broken ? s.h * 0.45 : s.h); break;
      case 'stele': box(s.x, terrainHeight(s.x, s.z) + s.h / 2, s.z, 1.0, s.h, 0.5, s.yaw); break;
      case 'rubble': cyl(s.x, s.z, s.r * 0.62, s.r * 0.7); break;
      case 'tree': cyl(s.x, s.z, s.r * 0.95, s.h * 0.5); break;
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
      case 'banner': cyl(s.x, s.z, 0.12, s.h); break;
      default: break; // pots, spears, fire and corruption never block movement
    }
  }
  for (const i of level.interactables) {
    if (i.kind === 'shrine') cyl(i.x, i.z, 0.75, 1.2);
    if (i.kind === 'winch') cyl(i.x, i.z, 0.6, 1.3);
    if (i.id === 'lore-plaque') box(i.x, terrainHeight(i.x, i.z) + 0.9, i.z, 1.2, 1.8, 0.4, -0.5);
  }
  return out;
}
