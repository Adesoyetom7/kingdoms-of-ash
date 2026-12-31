import type { AttackDef } from '../config/attacks';
import { ENEMY_AI, PLAYER, TIME } from '../config/tuning';
import type { Vec3 } from '../level/types';
import { sweepBlade } from './bladeSweep';
import { hasBlade } from './heroMotion';
import { clamp, dist2D, wrap, yawTo } from './math';
import type { Simulation } from './simulation';
import type { Actor } from './types';
import { setState } from './state';

export const isHostile = (a: Actor, b: Actor) => (a.faction === 'enemy') !== (b.faction === 'enemy');
export const alive = (a: Actor) => a.state.name !== 'dead';
const chest = (a: Actor) => ({ x: a.pos.x, y: a.pos.y + a.height * 0.68, z: a.pos.z });

/** Tests every attack that is in its active frames and applies whatever the defender made of it. */
export function resolveAttacks(sim: Simulation, dt: number) {
  for (const a of sim.actors) {
    const s = a.state, atk = s.attack;
    if (s.name !== 'attack' || !atk) continue;
    const into = s.t - atk.windup;
    if (into < 0 || into > atk.active + (a === sim.hero ? dt : 0)) continue;
    if (atk.shock && !s.fired) {
      s.fired = true;
      const f = atk.arc >= 3 ? 0 : 1.7;
      sim.emit({ type: 'shock', actor: a.id, at: { x: a.pos.x + Math.sin(a.yaw) * f, y: a.pos.y, z: a.pos.z + Math.cos(a.yaw) * f }, radius: atk.range });
    }
    if (a === sim.hero && hasBlade(atk.id)) { resolveBlade(sim, a, atk, dt); continue; }
    for (const t of sim.actors) {
      if (t === a || !alive(t) || a.hitIds.has(t.id) || !isHostile(a, t)) continue;
      if (dist2D(a.pos, t.pos) > atk.range + t.radius * 0.6) continue;
      if (Math.abs(a.pos.y - t.pos.y) > 1.7) continue;
      // Point-blank targets are always inside the arc.
      const off = Math.abs(wrap(yawTo(a.pos, t.pos) - a.yaw));
      if (off > atk.arc && dist2D(a.pos, t.pos) > a.radius + t.radius + 0.15) continue;
      a.hitIds.add(t.id);
      strike(sim, a, t, atk);
      if (a.state !== s) break;
    }
  }
}

/** Ade's blows are decided by where the steel really goes. One target is struck once per swing at most. */
function resolveBlade(sim: Simulation, a: Actor, atk: AttackDef, dt: number) {
  const s = a.state, open = sim.actors.filter((t) => t !== a && alive(t) && !a.hitIds.has(t.id) && isHostile(a, t));
  const hits: { target: Actor; at?: Vec3; cut?: Vec3 }[] = sweepBlade(a, atk, dt, sim.player.weapon, open);
  if (s.t >= atk.windup + atk.active) for (const t of open) {
    const near = dist2D(a.pos, t.pos) < a.radius + t.radius + PLAYER.closeAssist.distance && Math.abs(a.pos.y - t.pos.y) < 1.4;
    if (near && !hits.some((h) => h.target === t) && Math.abs(wrap(yawTo(a.pos, t.pos) - a.yaw)) < PLAYER.closeAssist.halfAngle) hits.push({ target: t });
  }
  for (const h of hits) {
    if (!sim.physics.lineOfSight(chest(a), chest(h.target))) continue;
    a.hitIds.add(h.target.id);
    strike(sim, a, h.target, atk, h);
    if (a.state !== s) return;
  }
}

const untouchable = (t: Actor) => ['execute', 'executed', 'rise', 'phaseShift', 'traverse', 'dormant'].includes(t.state.name);

interface Touch { at?: Vec3; cut?: Vec3 }
export function strike(sim: Simulation, a: Actor, t: Actor, atk: AttackDef, touch: Touch = {}) {
  if (t.faction === 'enemy' && t.state.name === 'dormant') { sim.wake(t); }
  else if (untouchable(t)) return;
  if (t.faction === 'player') strikePlayer(sim, a, t, atk);
  else strikeEnemy(sim, a, t, atk, touch);
}

function contactPoint(a: Actor, t: Actor) {
  const c = chest(t), d = dist2D(a.pos, t.pos) || 1;
  return { x: c.x + ((a.pos.x - t.pos.x) / d) * t.radius, y: c.y, z: c.z + ((a.pos.z - t.pos.z) / d) * t.radius };
}

function strikePlayer(sim: Simulation, a: Actor, p: Actor, atk: AttackDef) {
  const s = p.state, at = contactPoint(a, p);
  if (s.name === 'dodge' && s.t >= PLAYER.dodge.invulnFrom && s.t <= (s.variant === 1 ? PLAYER.dodge.step : s.variant === 2 ? PLAYER.dodge.back : PLAYER.dodge.roll).invulnTo) {
    if (s.t <= PLAYER.dodge.perfectWindow && !sim.player.perfect) {
      // Once per dodge, however many blades pass.
      sim.player.perfect = true; sim.player.focus = PLAYER.focus.duration; sim.player.counter = PLAYER.focus.counterTime;
      sim.emit({ type: 'perfectDodge', actor: p.id, slowed: sim.clock.bend() });
    }
    return;
  }
  if (sim.player.invuln > 0 || s.name === 'knockdown' || s.name === 'arise') return;

  const facing = Math.abs(wrap(yawTo(p.pos, a.pos) - p.yaw)) < PLAYER.parry.facing;
  const guarding = s.name === 'block' || s.name === 'deflect';
  if (guarding && facing && atk.blockable) {
    if (sim.player.parryTimer > 0) {
      sim.player.parryTimer = Math.max(sim.player.parryTimer, 0.08);
      sim.player.riposte = PLAYER.parry.riposteTime;
      sim.player.stamina = Math.min(PLAYER.maxStamina, sim.player.stamina + PLAYER.parry.staminaGain);
      p.yaw = yawTo(p.pos, a.pos);
      setState(p, 'deflect', 0.34, { variant: (sim.player.parryCount++) % 2 });
      push(p, a, 1.4);
      sim.emit({ type: 'parried', attacker: a.id, target: p.id, at });
      sim.clock.freeze(TIME.hold.parry); sim.clock.play('parry');
      a.sinceHurt = 0;
      if (addPosture(sim, a, PLAYER.parry.postureDamage)) return;
      if (atk.parryRecoil !== false) setState(a, 'recoil', a.brain?.def.armored ? 0.75 : 0.95);
      return;
    }
    sim.player.stamina -= atk.guardDamage;
    sim.player.staminaDelay = PLAYER.staminaRegenDelay;
    sim.emit({ type: 'blocked', attacker: a.id, target: p.id, at });
    sim.clock.freeze(TIME.hold.block);
    push(p, a, 1.5 + atk.guardDamage * 0.06);
    if (sim.player.stamina <= 0) {
      sim.player.stamina = 0;
      setState(p, 'guardBreak', PLAYER.hurt.guardBreak);
      sim.emit({ type: 'guardBreak', actor: p.id });
    } else {
      setState(p, 'block', Infinity, { t: 0, variant: 1 });
    }
    return;
  }

  p.hp = Math.max(0, p.hp - atk.damage);
  p.sinceHurt = 0;
  const heavy = atk.reaction !== 'light';
  sim.emit({ type: 'hit', attacker: a.id, target: p.id, at, dirX: Math.sin(a.yaw), dirZ: Math.cos(a.yaw), damage: atk.damage, heavy, attack: atk.id });
  sim.clock.freeze(atk.hitstop);
  push(p, a, atk.knockback);
  if (p.hp <= 0) { sim.killPlayer(); return; }
  sim.player.invuln = PLAYER.hurt.invulnAfter;
  const rel = wrap(yawTo(p.pos, a.pos) - p.yaw);
  const dir = { dirX: Math.sin(rel), dirZ: Math.cos(rel) };
  if (atk.reaction === 'knockdown') { p.yaw = yawTo(p.pos, a.pos); setState(p, 'knockdown', PLAYER.hurt.knockdown); }
  else setState(p, 'hit', heavy ? PLAYER.hurt.heavy : PLAYER.hurt.light, { ...dir, variant: heavy ? 1 : 0 });
}

function strikeEnemy(sim: Simulation, a: Actor, t: Actor, atk: AttackDef, touch: Touch) {
  const b = t.brain!, at = touch.at ?? contactPoint(a, t), pc = sim.player;
  if (b.mode !== 'combat') sim.alert(t, true);

  let damage = atk.damage, posture = atk.posture;
  const charge = a.state.charge ?? 0;
  if (charge > 0) { const c = 1 + clamp(charge / 0.7, 0, 1) * 0.55; damage *= c; posture *= c; }
  if (a.faction === 'player') {
    if (pc.focus > 0) { damage *= PLAYER.focus.damage; posture *= PLAYER.focus.posture; }
    if (pc.riposte > 0) { damage *= PLAYER.parry.riposteDamage; posture *= PLAYER.parry.ripostePosture; pc.riposte = 0; }
  }

  const free = t.state.name === 'move' || t.state.name === 'block';
  const facing = Math.abs(wrap(yawTo(t.pos, a.pos) - t.yaw)) < 1.4;
  if (b.def.guard && free && facing && (b.guardStreak >= 1 || sim.random() < b.def.guard.chance)) {
    // Trained enemies turn aside mashed attacks and answer them.
    b.guardStreak = 0;
    t.sinceHurt = 0;
    sim.emit({ type: 'blocked', attacker: a.id, target: t.id, at });
    if (atk.reaction !== 'light') {
      // A heavy blow is not turned aside. It beats the guard open.
      sim.emit({ type: 'guardBreak', actor: t.id }); sim.clock.freeze(atk.hitstop); push(t, a, atk.knockback * b.def.knockbackTaken);
      if (addPosture(sim, t, posture)) return;
      sim.releaseToken(t); setState(t, 'recoil', 0.85); return;
    }
    sim.clock.freeze(TIME.hold.block);
    push(a, t, 2.4);
    if (addPosture(sim, t, posture * b.def.guard.postureTaken)) return;
    setState(t, 'block', 0.2, { variant: 1 });
    b.nextAttack = b.def.guard.counter; b.cooldown = 0; b.hasToken = true;
    return;
  }
  b.guardStreak++;

  t.hp = Math.max(0, t.hp - damage);
  t.sinceHurt = 0;
  const heavy = atk.reaction !== 'light';
  sim.emit({ type: 'hit', attacker: a.id, target: t.id, at, dirX: Math.sin(a.yaw), dirZ: Math.cos(a.yaw), damage, heavy, attack: atk.id, cut: touch.cut });
  sim.clock.freeze(atk.hitstop);
  push(t, a, atk.knockback * b.def.knockbackTaken);

  if (t.state.name === 'broken') { if (t.hp <= 0 && !isElite(t)) sim.killEnemy(t, a); return; }
  if (t.hp <= 0) {
    if (isElite(t)) breakPosture(sim, t); // the Guardian only falls to an execution
    else sim.killEnemy(t, a);
    return;
  }
  if (addPosture(sim, t, posture)) return;

  const committed = t.state.name === 'attack' && b.def.armored;
  if (committed || b.hardened > 0) return;
  if (b.def.armored && !heavy && t.state.name !== 'recoil' && t.state.name !== 'hit') return;
  b.stunHits++;
  if (b.stunHits > ENEMY_AI.maxStunHits) {
    b.stunHits = 0; b.hardened = ENEMY_AI.hardenedTime; b.cooldown = 0;
    return;
  }
  // The body goes the way the blade was going: a cut from the left turns the target to its right.
  const from = yawTo(t.pos, a.pos), c = touch.cut, side = c ? clamp(c.x * Math.cos(from) - c.z * Math.sin(from), -1, 1) * 0.8 : 0, rel = wrap(from - side - t.yaw);
  sim.releaseToken(t);
  setState(t, 'hit', atk.reaction === 'knockdown' ? 1.1 : heavy ? 0.78 : 0.44, { dirX: Math.sin(rel), dirZ: Math.cos(rel), variant: heavy ? 1 : 0 });
}

export const isElite = (t: Actor) => !!t.brain?.def.phases;

/** Returns true if this broke the actor's posture. */
export function addPosture(sim: Simulation, t: Actor, amount: number): boolean {
  if (!t.brain || t.state.name === 'broken') return false;
  t.posture = Math.min(t.maxPosture, t.posture + amount);
  if (t.posture < t.maxPosture) return false;
  breakPosture(sim, t);
  return true;
}

export function breakPosture(sim: Simulation, t: Actor) {
  t.posture = t.maxPosture;
  sim.releaseToken(t);
  setState(t, 'broken', t.brain!.def.brokenTime);
  sim.clock.play('postureBreak');
  sim.emit({ type: 'postureBreak', actor: t.id, at: chest(t) });
}

/** Impulse on `t` away from `from`. */
export function push(t: Actor, from: Actor, speed: number) {
  const d = dist2D(t.pos, from.pos) || 1;
  t.kx = ((t.pos.x - from.pos.x) / d) * speed * 2.2;
  t.kz = ((t.pos.z - from.pos.z) / d) * speed * 2.2;
}

export function canExecute(p: Actor, t: Actor) {
  return t.state.name === 'broken' && t.state.t > 0.15 && dist2D(p.pos, t.pos) < PLAYER.execution.range + t.radius && Math.abs(p.pos.y - t.pos.y) < 1.5;
}
