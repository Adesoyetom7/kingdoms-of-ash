import type { AttackDef } from '../config/attacks';
import { WEAPONS, type WeaponId } from '../config/weapons';
import type { Vec3 } from '../level/types';
import { attackClipTime, bladeAt } from './heroMotion';
import { clamp, lerp, wrap } from './math';
import type { Actor } from './types';

/** Samples per simulation step. At the fastest cut the tip moves about 7 cm between samples, less than the blade's own reach. */
const SUB = 4;
const e = new Float64Array(6);
export interface Contact { target: Actor; at: Vec3; cut: Vec3 }

/**
 * Sweeps the edge of the sword through the step that just happened and reports every target it passed through, in order.
 * The path was recorded from Ade's real animation, so a blow lands on the frame where the steel arrives.
 */
export function sweepBlade(a: Actor, atk: AttackDef, dt: number, weapon: WeaponId, targets: Actor[]): Contact[] {
  const w = WEAPONS[weapon], out: Contact[] = [], t1 = a.state.t, t0 = t1 - dt; let last: Vec3 | null = null;
  for (let i = 0; i <= SUB; i++) {
    const k = i / SUB, t = lerp(t0, t1, k); if (t < atk.windup || t > atk.windup + atk.active + 1e-6) { last = null; continue; }
    bladeAt(atk.id, attackClipTime(atk.id, atk, t), e);
    const yaw = a.prevYaw + wrap(a.yaw - a.prevYaw) * k, s = Math.sin(yaw), c = Math.cos(yaw), x = lerp(a.prev.x, a.pos.x, k), y = lerp(a.prev.y, a.pos.y, k), z = lerp(a.prev.z, a.pos.z, k);
    const put = (o: number): Vec3 => ({ x: x + e[o] * c + e[o + 2] * s, y: y + e[o + 1], z: z - e[o] * s + e[o + 2] * c });
    const hilt = put(0), tip = put(3), len = Math.hypot(tip.x - hilt.x, tip.y - hilt.y, tip.z - hilt.z) || 1, r = 1 + w.reach / len;
    const end = { x: hilt.x + (tip.x - hilt.x) * r, y: hilt.y + (tip.y - hilt.y) * r, z: hilt.z + (tip.z - hilt.z) * r };
    const cut = last ? { x: end.x - last.x, y: end.y - last.y, z: end.z - last.z } : { x: 0, y: 0, z: 0 };
    for (const o of targets) {
      if (out.some((q) => q.target === o)) continue;
      const hit = segmentToCapsule(hilt, end, o); if (hit.d > o.radius + w.thickness) continue;
      const n = Math.hypot(cut.x, cut.y, cut.z) || 1; out.push({ target: o, at: hit.at, cut: { x: cut.x / n, y: cut.y / n, z: cut.z / n } });
    }
    last = end;
  }
  return out;
}

/** Closest approach of a segment to the upright spine of an actor's capsule, and where that is on the target's surface. */
function segmentToCapsule(p: Vec3, q: Vec3, o: Actor) {
  const lo = o.pos.y + o.radius, hi = o.pos.y + o.height - o.radius, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, rx = p.x - o.pos.x, rz = p.z - o.pos.z;
  const at = (s: number) => { const y = p.y + dy * s, c = clamp(y, lo, hi); return { x: rx + dx * s, dy: y - c, c, z: rz + dz * s }; };
  // Nearest in plan first, then against the nearer cap if that point is above or below the body.
  const A = dx * dx + dz * dz; let s = A > 1e-9 ? clamp(-(rx * dx + rz * dz) / A, 0, 1) : 0, g = at(s);
  if (Math.abs(g.dy) > 1e-6) { const L = A + dy * dy || 1; s = clamp(-(rx * dx + rz * dz + (p.y - g.c) * dy) / L, 0, 1); g = at(s); }
  const d = Math.hypot(g.x, g.dy, g.z), f = d > 1e-5 ? Math.min(1, o.radius / d) : 0;
  return { d, at: { x: o.pos.x + g.x * f, y: g.c + g.dy * f, z: o.pos.z + g.z * f } };
}
