import { PLAYER } from '../config/tuning';
import type { TraversalLink } from '../level/types';
import { clamp, smoothstep, turnTo, wrap } from './math';
import type { Simulation } from './simulation';
import { setState } from './state';
import type { Actor } from './types';

/**
 * Getting over things. Ade climbs and leaps only where the level says so (`links`). Everywhere else a wall is a wall:
 * a jump is held back so he comes down in front of it, and with his face against it he does not jump at all.
 */
const T = PLAYER.traverse, AIR = (2 * PLAYER.jump.speed) / 22;

/** Seconds a move takes, by the way it goes. */
const lengthOf = (l: TraversalLink, reverse: boolean) => (l.kind === 'leap' ? T.leap : reverse ? T.drop : T.climb);
export const ends = (l: TraversalLink, reverse?: boolean) => (reverse ? { a: l.to, b: l.from } : { a: l.from, b: l.to });

/** Is the far side really there, with room to stand on it? A ledge that has been blocked is not offered. */
export function ledgeClear(sim: Simulation, l: TraversalLink, reverse: boolean) {
  const { b } = ends(l, reverse), y = sim.physics.groundBelow({ x: b.x, y: b.y + 0.8, z: b.z }, 1.6);
  return y !== null && Math.abs(y - b.y) < 0.5 && sim.physics.roomFor({ x: b.x, y, z: b.z }, 0.3);
}

export function startLink(sim: Simulation, l: { link: TraversalLink; reverse: boolean }) {
  const p = sim.hero; if (!ledgeClear(sim, l.link, l.reverse)) return false;
  setState(p, 'traverse', lengthOf(l.link, l.reverse), { ...l, held: 0 }); sim.emit({ type: 'traverse', actor: p.id, kind: l.link.kind }); return true;
}

/** A jump towards a marked ledge or gap becomes that climb or leap. */
export function linkAhead(sim: Simulation, yaw: number) {
  const l = sim.progress.nearLink(); if (!l) return null;
  const { a, b } = ends(l.link, l.reverse); return Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - yaw)) < T.facing ? l : null;
}

/** How fast a jump may carry him towards `yaw`: full speed in the open, less when something too high to clear stands in the way, and null for no jump at all. */
export function jumpSpeed(sim: Simulation, yaw: number, wanted: number): number | null {
  const p = sim.hero, reach = Math.max(wanted, 1) * AIR + 0.4, d = sim.physics.ahead(p.pos, yaw, reach); if (d === null) return wanted;
  const beyond = d + 0.34 + 0.25, top = sim.physics.groundBelow({ x: p.pos.x + Math.sin(yaw) * beyond, y: p.pos.y + 2.6, z: p.pos.z + Math.cos(yaw) * beyond }, 3);
  if (top !== null && top - p.pos.y < T.clears) return wanted;
  return d < T.tooClose ? null : Math.min(wanted, Math.max(0, d - 0.2) / AIR);
}

export function updateTraverse(sim: Simulation, p: Actor, dt: number) {
  const s = p.state, l = s.link!, { a, b } = ends(l, s.reverse), yaw = Math.atan2(b.x - a.x, b.z - a.z);
  if (!s.fired) {
    // First he walks to the right spot and faces it, so hands meet stone. This costs a moment, never a teleport.
    const dx = a.x - p.pos.x, dz = a.z - p.pos.z, d = Math.hypot(dx, dz), off = Math.abs(wrap(yaw - p.yaw)), slack = l.kind === 'leap' ? 0.45 : 0.1;
    p.yaw = turnTo(p.yaw, yaw, T.turn * dt); s.t = 0; s.held = (s.held ?? 0) + dt;
    if ((d > slack || off > 0.12) && s.held < T.align) {
      const v = d > 0.03 ? Math.min(T.walk, d / dt) : 0; p.vx = (dx / (d || 1)) * v; p.vz = (dz / (d || 1)) * v; sim.physics.move(p, p.vx * dt, -2 * dt, p.vz * dt); return;
    }
    s.fired = true; s.dirX = p.pos.x; s.dirZ = p.pos.z; s.charge = p.pos.y;
    if (l.kind === 'climb' && !s.reverse) s.travel = (sim.physics.ahead(p.pos, yaw, 1.5) ?? 0.3) + 0.34; // how far the lip is, for the hands
  }
  const k = clamp(s.t / s.dur, 0, 1); p.vx = p.vz = p.vy = 0; p.yaw = turnTo(p.yaw, yaw, 0.2);
  let h: number, y: number;
  if (l.kind === 'leap') {
    h = clamp((k - 0.2) / 0.56, 0, 1);
    y = s.charge! + (b.y - s.charge!) * h + Math.sin(h * Math.PI) * 0.95;
  } else if (s.reverse) {
    h = clamp(k / 0.45, 0, 1);
    y = s.charge! + (b.y - s.charge!) * clamp((k - 0.3) / 0.4, 0, 1) ** 2;
  } else {
    // Up on the arms first, then forward over the lip once the hips are above it.
    h = smoothstep(0.52, 0.94, k); y = s.charge! + (b.y - s.charge!) * smoothstep(0.14, 0.72, k);
  }
  p.pos.x = s.dirX! + (b.x - s.dirX!) * h; p.pos.z = s.dirZ! + (b.z - s.dirZ!) * h; p.pos.y = y;
  sim.physics.place(p);
  if (k >= 1) { p.grounded = true; setState(p, 'move'); }
}
