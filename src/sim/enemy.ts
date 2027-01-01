import { ATTACKS } from '../config/attacks';
import type { AttackDef } from '../config/attacks';
import { RESURRECTION, type AttackChoice, type EnemyDef } from '../config/enemies';
import { ENEMY_AI, GROUP, NAV, STEALTH } from '../config/tuning';
import type { Spawn, Vec3 } from '../level/types';
import { alive, isElite } from './combat';
import { clamp, dist2D, lerp, turnTo, wrap, yawTo } from './math';
import { lungeMotion } from './player';
import type { Simulation } from './simulation';
import { setState } from './state';
import type { Actor, EnemyBrain, EnemyMode, StateName } from './types';

/**
 * What an enemy is thinking. `mode` below is one of these, `state` on the actor is what its body is doing, and the body always
 * wins: a struck enemy is staggered whatever it had in mind. The table says which modes each may lead to, and tests hold it to that.
 *
 *   idle, patrol -> suspicious -> alerted -> pursuit -> positioning -> preparing -> attacking -> recovering -> positioning
 *                                                       positioning -> guarding -> positioning
 *   any fighting mode -> returning (Ade is lost or too far) -> idle, patrol
 */
export const MODES: Record<EnemyMode, EnemyMode[]> = {
  idle: ['suspicious', 'alerted', 'pursuit'], patrol: ['suspicious', 'alerted', 'pursuit'],
  suspicious: ['alerted', 'returning', 'pursuit'], alerted: ['pursuit'],
  pursuit: ['positioning', 'preparing', 'suspicious', 'returning', 'attacking'], positioning: ['pursuit', 'preparing', 'guarding', 'suspicious', 'returning', 'attacking'],
  preparing: ['positioning', 'attacking', 'guarding', 'pursuit', 'suspicious', 'returning'], attacking: ['recovering', 'staggered'], guarding: ['positioning', 'attacking', 'preparing', 'returning', 'staggered'],
  staggered: ['recovering'], recovering: ['positioning', 'preparing', 'returning', 'suspicious', 'attacking', 'pursuit'], returning: ['idle', 'patrol', 'suspicious', 'alerted', 'pursuit'], dead: [],
};
const FIGHTING = new Set<EnemyMode>(['pursuit', 'positioning', 'preparing', 'attacking', 'guarding', 'staggered', 'recovering']);
/** Is it in the fight, as opposed to unaware, wondering or walking home? */
export const engaged = (a: Actor) => !!a.brain && FIGHTING.has(a.brain.mode);
/** What the body does to the mind. */
const BODY: Partial<Record<StateName, EnemyMode>> = { attack: 'attacking', block: 'guarding', hit: 'staggered', recoil: 'staggered', broken: 'staggered', knockdown: 'staggered', arise: 'staggered', executed: 'staggered', dead: 'dead', rise: 'recovering', phaseShift: 'recovering' };

export const createBrain = (def: EnemyDef, spawn: Spawn): EnemyBrain => ({
  def, spawn, mode: post(spawn), modeT: 0, cooldown: 0.4, strafe: 1, strafeT: 0, hasToken: false, nextAttack: null,
  patrolIndex: 0, patrolWait: 1, stunHits: 0, hardened: 0, guardStreak: 0, phase: 0, stuck: 0,
  awareness: 0, unseen: 0, seen: null, seesT: 0, sees: false, shieldRest: 0, shieldT: 0, blocks: 0, waited: 0, rank: 0, route: null, routeT: 0,
});
/** Marks the phase shift in which he falls and is filled again. */
export const RISING = 5;
const post = (s: Spawn): EnemyMode => (s.behaviour === 'patrol' && s.patrol ? 'patrol' : 'idle');
export function setMode(e: Actor, mode: EnemyMode) { const b = e.brain!; if (b.mode === mode) return; b.mode = mode; b.modeT = 0; b.route = null; b.routeT = 0; if (mode !== 'guarding') b.shieldT = 0; }

const current = (b: EnemyBrain): { attacks: AttackChoice[]; cooldown: [number, number]; speed: number } =>
  b.phase > 0 && b.def.stages ? b.def.stages[b.phase - 1] : b.phase > 0 && b.def.phases?.length ? b.def.phases[b.phase - 1] : { attacks: b.def.attacks, cooldown: b.def.cooldown, speed: 1 };

/** Whether the Ash has filled him a second time. */
export const risen = (b: EnemyBrain) => !!b.def.stages?.some((s, i) => s.rises && b.phase > i);
const quick = new Map<string, AttackDef>();
/** His blows, as fast as he is now. The whole of a blow is shortened evenly, so its picture, its steel and its warning stay together. */
function blow(b: EnemyBrain, id: string): AttackDef {
  const a = ATTACKS[id]; if (!risen(b)) return a; let q = quick.get(id); if (!q) { const k = RESURRECTION.attackSpeed; quick.set(id, (q = { ...a, windup: a.windup / k, active: a.active / k, recovery: a.recovery / k })); } return q;
}

export function updateEnemy(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, s = e.state, hero = sim.hero;
  s.t += dt; e.sinceHurt += dt; b.modeT += dt;
  b.cooldown -= dt; b.hardened = Math.max(0, b.hardened - dt); b.shieldRest = Math.max(0, b.shieldRest - dt);
  if (e.sinceHurt > ENEMY_AI.postureRegenDelay && s.name !== 'broken' && s.name !== 'executed') {
    // Wounded enemies recover their footing more slowly, so health damage still matters.
    e.posture = Math.max(0, e.posture - b.def.postureRegen * (0.35 + 0.65 * (e.hp / e.maxHp)) * dt);
  }
  if (e.sinceHurt > 1.2) { b.stunHits = 0; b.guardStreak = 0; }
  if (s.name !== 'dormant' && s.name !== 'move') { const m = BODY[s.name]; if (m) setMode(e, m); }

  const stop = () => { const k = Math.max(0, 1 - 12 * dt); e.vx *= k; e.vz *= k; };
  switch (s.name) {
    case 'move': if (b.held) { stop(); e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), 4 * dt); return; } break;
    case 'attack': return updateAttack(sim, e, dt);
    case 'dormant':
      stop();
      if (b.def.phases) return; if (b.spawn.waits ? sim.stirs(e) : dist2D(e.pos, hero.pos) < (sim.player.crouching ? 2.5 : 6.5) && inView(sim, e)) sim.wake(e);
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
        setState(e, 'rise', 0.8);
      }
      return;
    case 'executed':
      stop();
      if (s.t >= s.dur) {
        if (b.due) return sim.beginStage(e);
        if (e.hp > 0) { e.posture = 0; b.hardened = 1.6; b.cooldown = 0.5; setState(e, 'rise', 0.9); } // it took him to his knees, and he has more in him
        else if (isElite(e) && b.phase < b.def.phases!.length) sim.beginPhase(e);
        else sim.killEnemy(e, hero, true);
      }
      return;
    case 'phaseShift':
      stop(); if (s.variant === RISING) return sim.resurrect(e, dt);
      if (!b.def.stages) e.hp = e.maxHp * clamp(s.t / 1.6, 0.02, 1);
      e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), 3 * dt);
      if (!s.fired && s.t > 1.35) { s.fired = true; sim.phaseBurst(e); }
      if (s.t >= s.dur) setState(e, 'move');
      return;
    case 'knockdown': stop(); if (s.t >= s.dur) setState(e, 'arise', 1.35); return;
    case 'dead': stop(); return;
    default: // hit, recoil, block, arise
      stop();
      if (s.t >= s.dur) { if (s.name === 'arise') b.hardened = 0.6; setState(e, 'move'); }
      return;
  }

  const turn = b.def.stages?.[b.phase]; if (turn && engaged(e) && e.hp / e.maxHp <= turn.at) return sim.beginStage(e);
  look(sim, e, dt);
  switch (b.mode) {
    case 'idle': case 'patrol': return watch(sim, e, dt);
    case 'suspicious': return suspect(sim, e, dt);
    case 'alerted':
      stop();
      e.yaw = turnTo(e.yaw, yawTo(e.pos, hero.pos), b.def.turnRate * dt);
      if (b.modeT > ENEMY_AI.alertDelay) sim.alert(e, true);
      return;
    case 'returning': {
      const home = b.spawn;
      if (dist2D(e.pos, home) < 0.6) { e.hp = e.maxHp; e.posture = 0; if (b.def.stages) { b.phase = 0; b.due = false; } b.awareness = 0; setMode(e, post(home)); return; }
      go(sim, e, { x: home.x, y: e.pos.y, z: home.z }, b.def.walkSpeed * 1.6, dt, true);
      if (b.awareness > ENEMY_AI.suspicious && dist2D(hero.pos, home) < b.def.leash * 0.7) notice(sim, e);
      return;
    }
    // The body has finished what it was doing, so the mind takes over again.
    case 'attacking': case 'staggered': setMode(e, 'recovering'); stop(); return;
    case 'dead': return;
    default: return fight(sim, e, dt);
  }
}

const eyes = (a: Actor): Vec3 => ({ x: a.pos.x, y: a.pos.y + a.height * 0.88, z: a.pos.z });
/** Nothing solid between them. Checks the head and the chest, so a low wall hides only someone who is really behind it, or crouched behind it. */
const inView = (sim: Simulation, e: Actor) => { const from = eyes(e), h = sim.hero.pos, low = sim.player.crouching; return sim.physics.lineOfSight(from, { x: h.x, y: h.y + (low ? 1.05 : 1.6), z: h.z }) || sim.physics.lineOfSight(from, { x: h.x, y: h.y + (low ? 0.6 : 1.0), z: h.z }); };

/** How loud Ade is, as a share of an enemy's hearing. */
export function loudness(sim: Simulation) {
  const h = sim.hero, N = STEALTH.noise, v = Math.hypot(h.vx, h.vz); if (h.state.name === 'takedown') return N.crouch;
  if (['attack', 'dodge', 'jump', 'execute', 'block', 'deflect'].includes(h.state.name)) return N.fight;
  return sim.player.sprinting ? N.run : v < 0.3 ? N.still : sim.player.crouching ? N.crouch : N.walk;
}
/** Crouched among shrubs or in deep shadow, where the level says so. */
export const inCover = (sim: Simulation) => { const p = sim.hero.pos; return sim.player.crouching && (sim.level.cover ?? []).some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r); };
/** A sound somewhere. Whoever hears it goes to look, unless it is already fighting. */
export function hear(sim: Simulation, at: Vec3, radius: number) {
  for (const e of sim.actors) { const b = e.brain; if (!b || !alive(e) || engaged(e) || e.state.name !== 'move' || b.held || b.mode === 'alerted' || dist2D(e.pos, at) > radius || Math.abs(e.pos.y - at.y) > 5) continue; b.seen = { ...at }; b.awareness = Math.max(b.awareness, STEALTH.heard); b.seesT = 0.1; if (b.mode !== 'suspicious') notice(sim, e); else b.modeT = 0; }
}

/** Eyes and ears. Everything here is stopped by walls: an enemy only ever learns where Ade is by a clear line to Ade, or from an ally. */
function look(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, h = sim.hero, d = b.def, dist = dist2D(e.pos, h.pos), low = sim.player.crouching, near = dist < d.hearing * loudness(sim), fights = engaged(e);
  b.seesT -= dt;
  if (b.seesT <= 0) {
    b.seesT = 0.1; const sight = d.sight * (low ? STEALTH.crouch.sight : 1), cone = dist < sight && Math.abs(wrap(yawTo(e.pos, h.pos) - e.yaw)) < d.sightHalfAngle && !(dist > STEALTH.cover && inCover(sim));
    const could = h.state.name !== 'dead' && Math.abs(e.pos.y - h.pos.y) < 4 && dist < (fights ? d.leash : Math.max(sight, near ? 99 : 0)) && (fights || near || cone);
    const clear = could && inView(sim, e); b.sees = clear && (fights || cone); b.hears = clear && near;
  }
  if (b.sees) {
    b.unseen = 0; b.seen = { ...h.pos };
    // Certainty comes fast up close and slowly at the edge of sight, slower still for someone moving softly.
    const far = clamp(dist / d.sight, 0, 1), soft = low ? STEALTH.crouch.notice : sim.player.sprinting ? 1 : STEALTH.walk.notice;
    b.awareness = Math.min(1, b.awareness + (dt * soft) / ((d.notice ?? 0.35) * (0.3 + 0.7 * far)));
  } else if (b.hears && !fights) {
    // Heard, not seen: it wonders, turns towards the sound, and only then can it be sure.
    b.seen = { ...h.pos }; if (b.awareness < STEALTH.heard) b.awareness = Math.min(STEALTH.heard, b.awareness + dt * 1.6);
  } else { b.unseen += dt; b.awareness = Math.max(0, b.awareness - ENEMY_AI.forget * dt); }
}

function notice(sim: Simulation, e: Actor) {
  const b = e.brain!;
  if (b.awareness >= 1) { setMode(e, 'alerted'); sim.emit({ type: 'alerted', actor: e.id }); } else if (b.mode !== 'suspicious') { setMode(e, 'suspicious'); sim.emit({ type: 'suspicious', actor: e.id }); }
}

function watch(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!;
  if (b.awareness > ENEMY_AI.suspicious) return notice(sim, e);
  const pts = b.spawn.patrol;
  if (b.mode === 'patrol' && pts) {
    const [x, z] = pts[b.patrolIndex];
    if (Math.hypot(x - e.pos.x, z - e.pos.z) < 0.5) {
      e.vx = e.vz = 0; b.patrolWait -= dt;
      if (b.patrolWait <= 0) { b.patrolIndex = (b.patrolIndex + 1) % pts.length; b.patrolWait = 1.2 + sim.random() * 1.6; }
    } else go(sim, e, { x, y: e.pos.y, z }, b.def.walkSpeed, dt, true);
  } else { e.vx = e.vz = 0; e.yaw = turnTo(e.yaw, b.spawn.yaw, 1.5 * dt); }
}

/** Something was there. It stops, looks, walks over to where it was, looks round, and goes home if it finds nothing. */
function suspect(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, at = b.seen;
  if (b.awareness >= 1) return notice(sim, e);
  if (!at) return setMode(e, 'returning');
  if (b.sees || b.modeT < ENEMY_AI.look) { e.vx *= 0.85; e.vz *= 0.85; e.yaw = turnTo(e.yaw, yawTo(e.pos, at), b.def.turnRate * 0.6 * dt); if (b.sees) b.modeT = Math.min(b.modeT, ENEMY_AI.look); return; }
  if (dist2D(e.pos, at) > 1 && b.modeT < ENEMY_AI.look + 7 && dist2D(e.pos, b.spawn) < b.def.leash) { if (go(sim, e, at, b.def.walkSpeed * 1.3, dt, true)) { b.patrolWait = ENEMY_AI.search; return; } }
  e.vx *= 0.85; e.vz *= 0.85; b.patrolWait -= dt; e.yaw += Math.sin(b.patrolWait * 1.9) * 1.1 * dt;
  if (b.patrolWait <= 0) { b.patrolWait = 1; setMode(e, 'returning'); }
}

/** Walks to a point by the shortest way round whatever is in between. Returns false when there is no way. */
function go(sim: Simulation, e: Actor, to: Vec3, speed: number, dt: number, face: boolean): boolean {
  const b = e.brain!; b.routeT -= dt;
  if (b.routeT <= 0) { b.routeT = NAV.again * (0.8 + sim.random() * 0.4); b.route = sim.nav.path(e.pos, to, e.radius); }
  if (!b.route) { steer(sim, e, yawTo(e.pos, to) + detour(e, dt), speed, dt, face); return dist2D(e.pos, to) < 6; }
  while (b.route.length && dist2D(e.pos, b.route[0]) < 0.35) b.route.shift();
  steer(sim, e, yawTo(e.pos, b.route[0] ?? to), speed, dt, face); return true;
}

/** Moves along a heading while keeping clear of the others. Enemies refuse to step off ledges. */
function steer(sim: Simulation, e: Actor, yaw: number, speed: number, dt: number, face: boolean) {
  let x = Math.sin(yaw), z = Math.cos(yaw);
  for (const o of sim.actors) {
    if (o === e || !o.brain || !alive(o)) continue; const d = dist2D(e.pos, o.pos); if (d > GROUP.spacing || d < 1e-3) continue;
    // Sideways as well as away, so two who meet head on slide past instead of stopping.
    const k = (1 - d / GROUP.spacing) * 2.4, ax = (e.pos.x - o.pos.x) / d, az = (e.pos.z - o.pos.z) / d; x += (ax + az * 0.5) * k; z += (az - ax * 0.5) * k;
  }
  const n = Math.hypot(x, z), v = speed * Math.min(1, n); if (n > 1e-3) { x /= n; z /= n; }
  const ahead = e.radius + 0.5;
  if (sim.physics.groundBelow({ x: e.pos.x + x * ahead, y: e.pos.y + 1, z: e.pos.z + z * ahead }, 2.8) === null) { e.vx = e.vz = 0; return; }
  const k = Math.min(1, 9 * dt);
  e.vx = lerp(e.vx, x * v, k); e.vz = lerp(e.vz, z * v, k);
  if (face) e.yaw = turnTo(e.yaw, Math.atan2(x, z), e.brain!.def.turnRate * dt);
}

function fight(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, d = b.def, h = sim.hero, cur = current(b);
  const dist = dist2D(e.pos, h.pos), toHero = yawTo(e.pos, h.pos);
  if (h.state.name === 'dead' || (dist2D(e.pos, b.spawn) > d.leash && dist > 5)) { sim.releaseToken(e); setMode(e, 'returning'); b.awareness = 0; return; }
  // Out of sight it hunts the last place it saw Ade, never the place Ade has moved to since.
  if (b.unseen > 0.6 && b.seen) {
    sim.releaseToken(e); if (b.mode !== 'pursuit') setMode(e, 'pursuit');
    const there = dist2D(e.pos, b.seen) < 1.1;
    if (there || b.unseen > (d.memory ?? 8)) { b.awareness = 0.6; b.patrolWait = ENEMY_AI.search; setMode(e, 'suspicious'); b.modeT = ENEMY_AI.look; return; }
    go(sim, e, b.seen, d.chaseSpeed * cur.speed, dt, true); return;
  }
  // No way to reach him: behind the shield while the arrows come, and back a few steps out of their path between them.
  b.cutOff = b.route === null && dist > 3.5 && b.routeT > 0 ? (b.cutOff ?? 0) + dt : 0;
  if (b.cutOff > 0.5) { sim.releaseToken(e); return pinned(sim, e, toHero, dist, dt); }
  const threat = shield(sim, e, dist, toHero);
  if (b.mode === 'guarding') {
    b.shieldT -= dt; e.yaw = turnTo(e.yaw, toHero, d.turnRate * 0.8 * dt); if (dist > d.holdRange + 1.5 || (b.shieldT <= 0 && !threat)) { setMode(e, 'positioning'); return; }
    // Behind the shield it gives ground a little, and does not chase.
    if (dist < 2) steer(sim, e, toHero + Math.PI, d.strafeSpeed * 0.6, dt, false); else { e.vx *= 0.85; e.vz *= 0.85; } return;
  }
  if (b.mode === 'recovering') { e.vx *= 0.85; e.vz *= 0.85; if (b.modeT > 0.3 || b.nextAttack) setMode(e, 'positioning'); else return; }
  e.yaw = turnTo(e.yaw, toHero, d.turnRate * dt);

  if (b.hasToken) {
    setMode(e, 'preparing');
    if (sim.crossing(e)) { e.vx *= 0.85; e.vz *= 0.85; b.modeT = 0; return; }
    if (b.nextAttack && dist < 3.4) return begin(sim, e, b.nextAttack);
    const reachable = cur.attacks.filter((a) => dist >= a.min && dist <= a.max);
    if (reachable.length && !sim.mayAttack) { e.vx *= 0.85; e.vz *= 0.85; b.modeT = 0; return; } // in reach, but a comrade has only just swung
    if (reachable.length && Math.abs(wrap(toHero - e.yaw)) < 0.45 && Math.abs(e.pos.y - h.pos.y) < 1.2) {
      let r = sim.random() * reachable.reduce((n, a) => n + a.weight, 0);
      const pick = reachable.find((a) => (r -= a.weight) <= 0) ?? reachable[0];
      return begin(sim, e, pick.id);
    }
    if (b.modeT > GROUP.patience) { sim.releaseToken(e); b.cooldown = 0.8; setMode(e, 'positioning'); return; }
    go(sim, e, h.pos, d.chaseSpeed * cur.speed, dt, false);
    return;
  }

  // Waiting a turn: hold at range, circle, keep eyes on Ade. The third and later stand further back.
  const hold = d.holdRange + (b.rank >= GROUP.inner ? GROUP.outer : 0);
  if (dist > hold + 1.6) { setMode(e, 'pursuit'); go(sim, e, h.pos, d.chaseSpeed * cur.speed, dt, false); return; }
  setMode(e, 'positioning');
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafeT = 1.4 + sim.random() * 1.8; b.strafe = sim.random() < 0.5 ? -1 : 1; if (sim.random() < 0.22) b.strafe = 0; b.strafe = spread(sim, e) || b.strafe; }
  const radial = clamp((dist - hold) * 1.1, -1, 1), yaw = toHero + Math.atan2(b.strafe, radial || 0.001), speed = d.strafeSpeed * clamp(Math.hypot(b.strafe, radial), 0, 1);
  const bx = e.pos.x + Math.sin(yaw) * 0.9, bz = e.pos.z + Math.cos(yaw) * 0.9;
  if (b.strafe && b.stuck > 0.4) { b.strafe = -b.strafe; b.stuck = 0; }
  if (speed > 0.1 && sim.physics.groundBelow({ x: bx, y: e.pos.y + 1, z: bz }, 2.4) !== null) { steer(sim, e, yaw, speed, dt, false); detour(e, dt); } else { e.vx *= 0.85; e.vz *= 0.85; }
}

/** Shot at from across a gap. It cannot answer, so it makes itself hard to hit, and lowers the shield often enough to be worth waiting for. */
function pinned(sim: Simulation, e: Actor, toHero: number, dist: number, dt: number) {
  const b = e.brain!, d = b.def, bow = sim.hero.state.name === 'aim' && Math.abs(wrap(yawTo(sim.hero.pos, e.pos) - sim.hero.yaw)) < 0.3; e.yaw = turnTo(e.yaw, toHero, d.turnRate * dt); b.routeT -= dt; if (b.routeT <= 0) b.route = sim.nav.path(e.pos, sim.hero.pos, e.radius), b.routeT = NAV.again * 3;
  if (b.mode === 'guarding') { e.vx *= 0.8; e.vz *= 0.8; if ((b.shieldT -= dt) <= 0) { setMode(e, 'positioning'); b.shieldRest = 1.9; } return; }
  if (d.shield && bow && b.shieldRest <= 0 && (e.sinceHurt < 5 || sim.random() < dt * 1.2)) { setMode(e, 'guarding'); b.shieldT = 1.4; b.blocks = 0; return; }
  if (b.mode !== 'positioning') setMode(e, 'positioning'); b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 1 + sim.random() * 1.6; b.strafe = sim.random() < 0.3 ? 0 : b.strafe > 0 ? -1 : 1; }
  const home = dist2D(e.pos, b.spawn), yaw = home > 5 ? yawTo(e.pos, { ...e.pos, x: b.spawn.x, z: b.spawn.z }) : toHero + Math.PI / 2 * b.strafe; if (b.strafe || home > 5) steer(sim, e, yaw, d.strafeSpeed * 1.25, dt, false); else { e.vx *= 0.85; e.vz *= 0.85; } void dist;
}

/** Which way to circle to open the gap between it and its nearest neighbour around Ade: 1, -1, or 0 when there is room. */
function spread(sim: Simulation, e: Actor) {
  const me = yawTo(sim.hero.pos, e.pos); let gap = 1.1, side = 0;
  for (const o of sim.actors) if (o !== e && engaged(o) && alive(o)) { const g = wrap(yawTo(sim.hero.pos, o.pos) - me); if (Math.abs(g) < gap) { gap = Math.abs(g); side = g > 0 ? 1 : -1; } }
  return side;
}

/** Raises the shield in answer to a swing it can see coming. Returns whether there is still something to hide from. */
function shield(sim: Simulation, e: Actor, dist: number, toHero: number): boolean {
  const b = e.brain!, S = b.def.shield, h = sim.hero, a = h.state; if (!S) return false;
  const swing = a.name === 'attack' && a.t < a.attack!.windup + a.attack!.active && dist < 3 && Math.abs(wrap(yawTo(h.pos, e.pos) - h.yaw)) < 0.9;
  if (swing && b.answered !== a) {
    b.answered = a; // one decision for each swing
    if (['positioning', 'preparing', 'pursuit'].includes(b.mode) && b.shieldRest <= 0 && Math.abs(wrap(toHero - e.yaw)) < 0.9 && sim.random() < S.raise) {
      sim.releaseToken(e); setMode(e, 'guarding'); b.shieldT = lerp(S.hold[0], S.hold[1], sim.random()); b.blocks = 0; b.shieldRest = S.rest;
    }
  }
  return swing && b.blocks < S.blocks;
}

/** A walker that stops making progress slides around the obstacle. Only used when the search finds no way. */
function detour(e: Actor, dt: number) {
  const b = e.brain!;
  // Measured from where it stood when last asked: `prev` is overwritten before minds run.
  const moved = b.was ? Math.hypot(e.pos.x - b.was.x, e.pos.z - b.was.z) / dt : 1; b.was = { x: e.pos.x, z: e.pos.z };
  b.stuck = moved < 0.35 ? Math.min(1.2, b.stuck + dt) : Math.max(0, b.stuck - dt * 0.7);
  return b.stuck > 0.25 ? 1.25 * (b.strafe || 1) : 0;
}

function begin(sim: Simulation, e: Actor, id: string) {
  const atk = blow(e.brain!, id);
  e.brain!.nextAttack = null; sim.attackBegan();
  setState(e, 'attack', atk.windup + atk.active + atk.recovery, { attack: atk });
  sim.emit({ type: 'telegraph', actor: e.id, perilous: !atk.blockable });
}

function updateAttack(sim: Simulation, e: Actor, dt: number) {
  const b = e.brain!, s = e.state, atk = s.attack!;
  if (s.t < atk.windup * atk.track) e.yaw = turnTo(e.yaw, yawTo(e.pos, sim.hero.pos), (b.def.attackTurn ?? b.def.turnRate) * dt);
  lungeMotion(sim, e, atk, dt);
  if (!s.variant && s.t >= atk.windup * 0.86) { s.variant = 1; sim.emit({ type: 'swing', actor: e.id, attack: atk.id, heavy: atk.reaction !== 'light' }); }
  // The next blow of a string comes only if Ade is still there to be struck. If not, it is left hanging, open.
  const goesOn = atk.chain && sim.hero.state.name !== 'dead' && (!b.def.blade || dist2D(e.pos, sim.hero.pos) < 4.2);
  if (s.t < s.dur + (atk.chain && !goesOn ? 0.6 : 0)) return;
  if (goesOn) return begin(sim, e, atk.chain!);
  sim.releaseToken(e);
  const [lo, hi] = current(b).cooldown;
  b.cooldown = lerp(lo, hi, sim.random());
  setState(e, 'move');
}
