import { AIM, LOCK_ON } from '../config/tuning';
import { alive, isElite } from './combat';
import { engaged } from './enemy';
import { dist2D, wrap, yawTo } from './math';
import type { Simulation } from './simulation';
import type { Actor, InputFrame } from './types';

const byId = (sim: Simulation, id: number | null) => (id === null ? null : sim.actor(id) ?? null);
export const lockTarget = (sim: Simulation) => byId(sim, sim.player.lockId);
/** The foe being fought: the hard lock when there is one, otherwise whoever soft targeting has settled on. */
export const aimTarget = (sim: Simulation) => lockTarget(sim) ?? byId(sim, sim.player.aimId);

const targetable = (sim: Simulation, e: Actor, height: number) => e.faction === 'enemy' && alive(e) && e.state.name !== 'dormant' && Math.abs(e.pos.y - sim.hero.pos.y) < height;
/** Chest to chest, or eye to head over a low wall. Stone in both ways means it cannot be aimed at. */
export function clearTo(sim: Simulation, e: Actor) {
  const p = sim.hero.pos;
  return sim.physics.lineOfSight({ x: p.x, y: p.y + 1.15, z: p.z }, { x: e.pos.x, y: e.pos.y + e.height * 0.62, z: e.pos.z })
    || sim.physics.lineOfSight({ x: p.x, y: p.y + 1.7, z: p.z }, { x: e.pos.x, y: e.pos.y + e.height * 0.92, z: e.pos.z });
}
const threatening = (e: Actor) => e.state.name === 'attack' && !!e.state.attack && e.state.t < e.state.attack.windup + e.state.attack.active;

/** Lower is better: near, where the player looks, where they push, and whoever is about to strike. */
function score(sim: Simulation, e: Actor, look: number, stick: number | null) {
  const p = sim.hero, S = AIM.score, to = yawTo(p.pos, e.pos), d = Math.max(0, dist2D(p.pos, e.pos) - (e.radius - 0.36));
  let v = d * S.distance + Math.abs(wrap(to - look)) * S.view;
  if (stick !== null) v += Math.abs(wrap(to - stick)) * S.stick;
  if (e.brain?.hasToken) v -= S.threat;
  if (threatening(e)) v -= S.swinging;
  if (!engaged(e)) v += S.unaware;
  if (e.id === sim.player.aimId) v -= S.current;
  return v;
}
function best(sim: Simulation, list: Actor[], look: number, stick: number | null) {
  // Sight is the dear part, so it is asked of the best first.
  for (const [e] of list.map((e) => [e, score(sim, e, look, stick)] as const).sort((a, b) => a[1] - b[1])) if (clearTo(sim, e)) return e;
  return null;
}

/** Whom a blow starting now is for. `stick` is the way the player pushes, when they push. */
export function strikeTarget(sim: Simulation, look: number, stick: number | null): Actor | null {
  const p = sim.hero, pc = sim.player, locked = lockTarget(sim);
  if (locked) return dist2D(locked.pos, p.pos) < 7 ? locked : null;
  const near = sim.actors.filter((e) => {
    if (!targetable(sim, e, AIM.height)) return false;
    const d = dist2D(e.pos, p.pos) - (e.radius - 0.36), to = yawTo(p.pos, e.pos);
    const ahead = Math.abs(wrap(to - (stick ?? look))) < AIM.ahead || (stick === null && Math.abs(wrap(to - p.yaw)) < AIM.ahead);
    return d < AIM.strike ? ahead || engaged(e) : d < AIM.strikeAhead && ahead;
  });
  const held = pc.aimHeld > 0 && near.find((e) => e.id === pc.aimId);
  return held && stick === null && clearTo(sim, held) ? held : best(sim, near, look, stick);
}

/** The next foe to one side, as the player sees it. Screen-right is clockwise, which is decreasing yaw. */
function beside(sim: Simulation, cur: Actor, side: number, range: number, height: number) {
  const p = sim.hero, from = yawTo(p.pos, cur.pos);
  const off = (e: Actor) => { const o = -wrap(yawTo(p.pos, e.pos) - from) * side; return o > 0 ? o : o + Math.PI * 2; };
  return sim.actors.filter((e) => e !== cur && targetable(sim, e, height) && dist2D(e.pos, p.pos) < range).sort((a, b) => off(a) - off(b)).find((e) => clearTo(sim, e)) ?? null;
}

export function updateAim(sim: Simulation, input: InputFrame, dt: number) {
  const pc = sim.player, side = pc.take('lockNext') ? 1 : pc.take('lockPrev') ? -1 : 0;
  updateLock(sim, input, side);
  pc.aimHeld = Math.max(0, pc.aimHeld - dt);
  if (pc.lockId !== null) { pc.aimId = pc.lockId; pc.aimLost = 0; return; }

  const p = sim.hero, look = (pc.aimLook -= dt) <= 0;
  if (look) pc.aimLook = AIM.every;
  let cur = byId(sim, pc.aimId);
  if (cur && (!targetable(sim, cur, AIM.height * 1.5) || !engaged(cur) || dist2D(cur.pos, p.pos) > AIM.breakRange)) cur = null;
  if (cur && look) { pc.aimLost = clearTo(sim, cur) ? 0 : pc.aimLost + AIM.every; if (pc.aimLost > AIM.lose) cur = null; }
  if (!cur) { if (pc.aimId !== null) pc.aimHeld = 0; pc.aimId = null; pc.aimLost = 0; }
  if (cur && side) { const e = beside(sim, cur, side, AIM.range, AIM.height); if (e) { pc.aimId = e.id; pc.aimHeld = AIM.keep; } return; }
  // A blow already swinging keeps its target.
  if (!look || pc.aimHeld > 0 || p.state.name === 'attack' || p.state.name === 'execute') return;
  const mag = Math.hypot(input.moveX, input.moveZ);
  const list = sim.actors.filter((e) => engaged(e) && targetable(sim, e, AIM.height) && dist2D(e.pos, p.pos) < AIM.range);
  pc.aimId = (list.length ? best(sim, list, input.lookYaw, mag > 0.3 ? Math.atan2(input.moveX, input.moveZ) : null) : null)?.id ?? cur?.id ?? null;
}

function updateLock(sim: Simulation, input: InputFrame, side: number) {
  const pc = sim.player, p = sim.hero, cur = lockTarget(sim);
  const pick = (range: number, half: number, except?: Actor) => {
    const off = (e: Actor) => Math.abs(wrap(yawTo(p.pos, e.pos) - input.lookYaw)), v = (e: Actor) => dist2D(e.pos, p.pos) * 0.5 + off(e) * 6;
    return sim.actors.filter((e) => e !== except && targetable(sim, e, 5) && dist2D(e.pos, p.pos) < range && off(e) < half).sort((a, b) => v(a) - v(b)).find((e) => clearTo(sim, e))?.id ?? null;
  };
  if (pc.take('lock')) { pc.lockId = cur ? null : pick(LOCK_ON.range, LOCK_ON.halfAngle) ?? pc.aimId; return; }
  if (!cur) { pc.lockId = null; return; }
  if (!alive(cur) || (cur.brain && cur.hp <= 0 && cur.state.name === 'executed' && !isElite(cur))) {
    pc.lockId = sim.actors.some((e) => engaged(e) && alive(e)) ? pick(LOCK_ON.autoSwitchRange, Math.PI, cur) : null;
    return;
  }
  if (dist2D(cur.pos, p.pos) > LOCK_ON.breakRange) { pc.lockId = null; return; }
  if (side) pc.lockId = beside(sim, cur, side, LOCK_ON.range, 5)?.id ?? pc.lockId;
}
