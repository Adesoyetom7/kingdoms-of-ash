import { ASSETS, LYING } from '../config/environment';
import type { ColliderDef } from './colliders';
import { terrainHeight } from './terrain';
import type { StructureOf } from './types';

export type Placed = StructureOf<'asset'>;
export const shapeOf = (s: Placed) => ASSETS[s.id].variants[s.variant ?? 'whole'];

/** Where the foot of an asset goes: the lowest ground under it, so no corner ever hangs in the air. */
export function footOf(s: Placed): number {
  if (s.y !== undefined) return s.y; const { hx, hz } = s.lying ? { hx: 0.5, hz: LYING.half } : ASSETS[s.id].foot, cs = Math.cos(s.yaw), sn = Math.sin(s.yaw); let low = Infinity;
  for (const u of [-0.8, 0, 0.8]) for (const w of [-0.7, 0, 0.7]) { const a = u * hx * s.scale, b = w * hz * s.scale; low = Math.min(low, terrainHeight(s.x + cs * a + sn * b, s.z - sn * a + cs * b)); }
  return low - 0.04 - (s.sunk ?? 0);
}

/** The solid parts of an asset, in the world. */
export function assetColliders(s: Placed): ColliderDef[] {
  const y = footOf(s), k = s.scale, cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), m = s.mirror ? -1 : 1;
  if (s.lying) return [{ shape: 'box', x: s.x, y: y + LYING.thick * k, z: s.z, hx: LYING.thick * k, hy: LYING.thick * k, hz: LYING.half * k, yaw: s.yaw }];
  return shapeOf(s).solid.map((p): ColliderDef => {
    const a = p.x * k * m, b = p.z * k, x = s.x + cs * a + sn * b, z = s.z - sn * a + cs * b;
    if (p.rise) { // a slab whose upper face runs from `to` at the front to `to + rise` at the back
      const run = p.hz! * 2, tilt = Math.atan2(p.rise, run), t = 0.25, half = (Math.hypot(run, p.rise) / 2) * k; return { shape: 'box', x: x - sn * Math.sin(tilt) * t, z: z - cs * Math.sin(tilt) * t, y: y + (p.to + p.rise / 2) * k - Math.cos(tilt) * t, hx: p.hx * k, hy: t, hz: half, yaw: s.yaw, tilt };
    }
    const from = p.from ? p.from * k : -0.4, h = p.to * k - from;
    return p.hz === undefined ? { shape: 'cylinder', x, z, y: y + from + h / 2, r: p.hx * k, hh: h / 2 } : { shape: 'box', x, z, y: y + from + h / 2, hx: p.hx * k, hy: h / 2, hz: p.hz * k, yaw: s.yaw };
  });
}

/** Is this spot under an asset? Grass keeps away, and the ground darkens a little. Returns metres to its edge, negative inside. */
export function edgeOf(s: Placed, x: number, z: number) {
  const { hx, hz } = s.lying ? { hx: LYING.thick, hz: LYING.half } : ASSETS[s.id].foot, dx = x - s.x, dz = z - s.z, cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), a = Math.abs(cs * dx - sn * dz) - hx * s.scale, b = Math.abs(sn * dx + cs * dz) - hz * s.scale;
  return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
}
