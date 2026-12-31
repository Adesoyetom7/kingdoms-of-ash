import { ATTACKS } from '../config/attacks';
import type { AttackChoice, EnemyDef } from '../config/enemies';
import { ENEMY_AI } from '../config/tuning';
import type { Spawn } from '../level/types';
import { isElite } from './combat';
import { clamp, dist2D, lerp, turnTo, wrap, yawTo } from './math';
import { lungeMotion } from './player';
import type { Simulation } from './simulation';
import { setState } from './state';
import type { Actor, EnemyBrain } from './types';

export const createBrain = (def: EnemyDef, spawn: Spawn): EnemyBrain => ({
  def, spawn, mode: 'idle', modeT: 0, cooldown: 0.4, strafe: 1, strafeT: 0, hasToken: false, nextAttack: null,
  patrolIndex: 0, patrolWait: 1, stunHits: 0, hardened: 0, guardStreak: 0, phase: 0, stuck: 0,
});

const current = (b: EnemyBrain): { attacks: AttackChoice[]; cooldown: [number, number]; speed: number } =>
  b.phase > 0 && b.def.phases ? b.def.phases[b.phase - 1] : { attacks: b.def.attacks, cooldown: b.def.cooldown, speed: 1 };

export function updateEnemy(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, s = e.state, hero = sim.hero;
  s.t += dt; e.sinceHurt += dt; b.modeT += dt;
  b.cooldown -= dt; b.hardened = Math.max(0, b.hardened - dt);
  if (e.sinceHurt > ENEMY_AI.postureRegenDelay && s.name !== 'broken' && s.name !== 'executed') {
    // Wounded enemies recover their footing more slowly, so health damage still matters.
    e.posture = Math.max(0, e.posture - b.def.postureRegen * (0.35 + 0.65 * (e.hp / e.maxHp)) * dt);
  }
  if (e.sinceHurt > 1.2) { b.stunHits = 0; b.guardStreak = 0; }

  const stop = () => { const k = Math.max(0, 1 - 12 * dt); e.vx *= k; e.vz *= k; };
  switch (s.name) {
    case 'move': if (b.held) { stop(); e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), 4 * dt); return; } break;
    case 'attack': return updateAttack(sim, e, dt);
    case 'dormant':
      stop();
      if (b.def.kind !== 'guardian' && dist2D(e.pos, hero.pos) < 6.5) sim.wake(e);
      return;
    case 'rise':
      stop();
      if (s.t > 0.3) e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), 3 * dt);
      if (s.t >= s.dur) setState(e, 'move');
      return;
    case 'broken':
      stop();
      if (s.t >= s.dur) {
        e.posture = e.maxPosture * 0.4;
        if (e.hp <= 0) e.hp = e.maxHp * 0.18;
        b.hardened = 1;
        setState(e, 'rise', 0.7);
      }
      return;
    case 'executed':
      stop();
      if (s.t >= s.dur) {
        if (isElite(e) && b.phase < b.def.phases!.length) sim.beginPhase(e);
        else sim.killEnemy(e, hero, true);
      }
      return;
    case 'phaseShift':
      stop();
      e.hp = e.maxHp * clamp(s.t / 1.6, 0.02, 1);
      e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), 3 * dt);
      if (!s.fired && s.t > 1.35) { s.fired = true; sim.phaseBurst(e); }
      if (s.t >= s.dur) setState(e, 'move');
      return;
    case 'dead': stop(); return;
    default: // hit, recoil, block
      stop();
      if (s.t >= s.dur) setState(e, 'move');
      return;
  }

  switch (b.mode) {
    case 'idle': return idle(sim, e, dt);
    case 'alert':
      stop();
      e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), b.def.turnRate * dt);
      if (b.modeT > ENEMY_AI.alertDelay) { sim.alert(e, true); }
      return;
    case 'return': {
      const home = b.spawn;
      if (dist2D(e.pos, home) < 0.6) { b.mode = 'idle'; e.hp = e.maxHp; e.posture = 0; return; }
      walk(sim, e, Math.atan2(home.x - e.pos.x, home.z - e.pos.z), b.def.walkSpeed * 1.6, dt, true);
      if (canSee(sim, e) && dist2D(hero.pos, home) < b.def.leash * 0.7) sim.alert(e, true);
      return;
    }
    case 'combat': return fight(sim, e, dt);
  }
}

function canSee(sim: Simulation, e: Actor) {
  const b = e.brain!, h = sim.hero;
  if (h.state.name === 'dead') return false;
  const d = dist2D(e.pos, h.pos), dy = Math.abs(e.pos.y - h.pos.y);
  if (dy > 4) return false;
  if (d < b.def.hearing * (sim.player.sprinting ? 2 : 1)) return true;
  if (d > b.def.sight || Math.abs(wrap(yawTo(e.pos, h.pos) - e.yaw)) > b.def.sightHalfAngle) return false;
  return sim.physics.lineOfSight({ x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z }, { x: h.pos.x, y: h.pos.y + 1.4, z: h.pos.z });
}

function idle(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!;
  if (canSee(sim, e)) { b.mode = 'alert'; b.modeT = 0; sim.emit({ type: 'alerted', actor: e.id }); return; }
  const pts = b.spawn.patrol;
  if (b.spawn.behaviour === 'patrol' && pts) {
    const [x, z] = pts[b.patrolIndex];
    if (Math.hypot(x - e.pos.x, z - e.pos.z) < 0.5) {
      e.vx = e.vz = 0; b.patrolWait -= dt;
      if (b.patrolWait <= 0) { b.patrolIndex = (b.patrolIndex + 1) % pts.length; b.patrolWait = 1.2 + sim.random() * 1.6; }
    } else walk(sim, e, Math.atan2(x - e.pos.x, z - e.pos.z), b.def.walkSpeed, dt, true);
  } else { e.vx = e.vz = 0; e.yaw = turnTo(e.yaw, b.spawn.yaw, 1.5 * dt); }
}

/** Steers along a heading. Enemies refuse to step off ledges. */
function walk(sim: Simulation, e: Actor, yaw: number, speed: number, dt: number, face: boolean) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  const ahead = e.radius + 0.5;
  if (sim.physics.groundBelow({ x: e.pos.x + nx * ahead, y: e.pos.y + 1, z: e.pos.z + nz * ahead }, 2.8) === null) { e.vx = e.vz = 0; return; }
  const k = Math.min(1, 9 * dt);
  e.vx = lerp(e.vx, nx * speed, k); e.vz = lerp(e.vz, nz * speed, k);
  if (face) e.yaw = turnTo(e.yaw, yaw, e.brain!.def.turnRate * dt);
}

function fight(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, d = b.def, h = sim.hero, cur = current(b);
  const dist = dist2D(e.pos, h.pos), toHero = yawTo(e.pos, h.pos);
  if (h.state.name === 'dead' || (dist2D(e.pos, b.spawn) > d.leash && dist > 5)) {
    sim.releaseToken(e); b.mode = 'return'; b.modeT = 0; return;
  }
  e.yaw = turnTo(e.yaw, toHero, d.turnRate * dt);

  if (b.hasToken) {
    if (b.nextAttack && dist < 3.4) return begin(sim, e, b.nextAttack);
    const reachable = cur.attacks.filter((a) => dist >= a.min && dist <= a.max);
    if (reachable.length && Math.abs(wrap(toHero - e.yaw)) < 0.5) {
      let r = sim.random() * reachable.reduce((n, a) => n + a.weight, 0);
      const pick = reachable.find((a) => (r -= a.weight) <= 0) ?? reachable[0];
      return begin(sim, e, pick.id);
    }
    walk(sim, e, toHero + detour(e, dt), d.chaseSpeed * cur.speed, dt, false);
    return;
  }

  // Waiting a turn: hold at range, circle, keep eyes on Ade.
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafeT = 1.4 + sim.random() * 1.8; b.strafe = sim.random() < 0.5 ? -1 : 1; if (sim.random() < 0.22) b.strafe = 0; }
  if (dist > d.holdRange + 1.6) walk(sim, e, toHero + detour(e, dt), d.chaseSpeed * cur.speed, dt, false);
  else {
    const radial = clamp((dist - d.holdRange) * 1.1, -1, 1);
    const yaw = toHero + Math.atan2(b.strafe, radial || 0.001);
    const speed = d.strafeSpeed * clamp(Math.hypot(b.strafe, radial), 0, 1);
    if (speed > 0.1) walk(sim, e, yaw, speed, dt, false); else { e.vx *= 0.85; e.vz *= 0.85; }
  }
}

/** There is no navmesh yet: a chaser that stops making progress slides around the obstacle. */
function detour(e: Actor, dt: number) {
  const b = e.brain!;
  const moved = Math.hypot(e.pos.x - e.prev.x, e.pos.z - e.prev.z) / dt;
  b.stuck = moved < 0.6 ? Math.min(1.2, b.stuck + dt) : Math.max(0, b.stuck - dt * 0.7);
  return b.stuck > 0.25 ? 1.25 * (b.strafe || 1) : 0;
}

function begin(sim: Simulation, e: Actor, id: string) {
  const atk = ATTACKS[id];
  e.brain!.nextAttack = null;
  setState(e, 'attack', atk.windup + atk.active + atk.recovery, { attack: atk });
  sim.emit({ type: 'telegraph', actor: e.id, perilous: !atk.blockable });
}

function updateAttack(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, s = e.state, atk = s.attack!;
  if (s.t < atk.windup * atk.track) e.yaw = turnTo(e.yaw, yawTo(e.pos, sim.hero.pos), b.def.turnRate * dt);
  lungeMotion(sim, e, atk, dt);
  if (!s.variant && s.t >= atk.windup * 0.86) { s.variant = 1; sim.emit({ type: 'swing', actor: e.id, attack: atk.id, heavy: atk.reaction !== 'light' }); }
  if (s.t < s.dur) return;
  if (atk.chain && sim.hero.state.name !== 'dead') return begin(sim, e, atk.chain);
  sim.releaseToken(e);
  const [lo, hi] = current(b).cooldown;
  b.cooldown = lerp(lo, hi, sim.random());
  setState(e, 'move');
}
