import { ABILITIES } from '../config/abilities';
import { ATTACKS, HEAVY_BRANCH_FROM, LIGHT_CHAIN, type AttackDef } from '../config/attacks';
import { LOCK_ON, PLAYER } from '../config/tuning';
import type { WeaponId } from '../config/weapons';
import { alive, isElite, isHostile } from './combat';
import { engaged } from './enemy';
import { approach, clamp, dist2D, turnTo, wrap, yawTo } from './math';
import type { Simulation } from './simulation';
import { setState } from './state';
import type { ActionName, Actor, InputFrame } from './types';

/** Player-only resources and timers. The body itself is an ordinary Actor. */
export class PlayerControl {
  stamina: number = PLAYER.maxStamina;
  staminaDelay = 0;
  heals: number = PLAYER.heal.charges;
  parryTimer = 0;
  parryCount = 0;
  riposte = 0;
  /** Time left in which a light attack is the counter to a perfect dodge. */
  counter = 0;
  perfect = false;
  weapon: WeaponId = 'oathkeeper';
  focus = 0;
  invuln = 0;
  lockId: number | null = null;
  combo = 0;
  comboGrace = 0;
  sprinting = false;
  exhausted = false;
  speed = 0;
  safe = { x: 0, y: 0, z: 0, yaw: Math.PI };
  private safeT = 0;
  private sinceBlock = 9;
  private buffer = new Map<ActionName, number>();

  press(a: ActionName) { this.buffer.set(a, PLAYER.inputBuffer); }
  /** Consumes a buffered press if there is one. */
  take(a: ActionName) { return this.buffer.delete(a); }
  has(a: ActionName) { return this.buffer.has(a); }
  clearBuffer() { this.buffer.clear(); }

  tick(dt: number, p: Actor) {
    for (const [k, v] of this.buffer) v - dt <= 0 ? this.buffer.delete(k) : this.buffer.set(k, v - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.riposte = Math.max(0, this.riposte - dt);
    this.counter = Math.max(0, this.counter - dt);
    this.focus = Math.max(0, this.focus - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.comboGrace = Math.max(0, this.comboGrace - dt);
    this.sinceBlock += dt;
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) {
      this.stamina = Math.min(PLAYER.maxStamina, this.stamina + (p.state.name === 'block' ? PLAYER.staminaRegenBlocking : PLAYER.staminaRegen) * dt);
      if (this.stamina > 25) this.exhausted = false;
    }
  }
  spend(n: number) {
    this.stamina = Math.max(0, this.stamina - n);
    this.staminaDelay = PLAYER.staminaRegenDelay;
    if (this.stamina <= 0) this.exhausted = true;
  }
  raiseGuard() {
    this.parryTimer = this.sinceBlock < PLAYER.parry.spamInterval ? PLAYER.parry.spamWindow : PLAYER.parry.window;
    this.sinceBlock = 0;
  }
  recordSafe(sim: Simulation, p: Actor, dt: number) {
    this.safeT -= dt;
    if (this.safeT > 0 || !p.grounded || p.state.name === 'traverse') return;
    this.safeT = 0.25;
    for (const [ox, oz] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
      if (sim.physics.groundBelow({ x: p.pos.x + ox, y: p.pos.y + 0.6, z: p.pos.z + oz }, 1.7) === null) return;
    }
    this.safe = { ...p.pos, yaw: p.yaw };
  }
}

const dodgeOf = (v = 0) => (v === 0 ? PLAYER.dodge.roll : v === 1 ? PLAYER.dodge.step : PLAYER.dodge.back);
/** The one light button reads the moment: counter, riposte, running lunge, or the next blow of the chain. */
function lightAttack(pc: PlayerControl, rolled = false): string {
  if (pc.counter > 0) return 'counter';
  if (pc.riposte > 0) return 'riposte';
  if (pc.sprinting || rolled) return 'lunge';
  return pc.comboGrace > 0 ? LIGHT_CHAIN[pc.combo % 4] : 'light1';
}
const moveYaw = (i: InputFrame) => Math.atan2(i.moveX, i.moveZ);

export function updatePlayer(sim: Simulation, input: InputFrame, dt: number) {
  const p = sim.hero, pc = sim.player, s = p.state;
  for (const a of Object.keys(input.pressed) as ActionName[]) if (input.pressed[a]) pc.press(a);
  pc.tick(dt, p);
  s.t += dt;
  updateLock(sim, input);
  if (pc.take('block')) pc.raiseGuard();

  const target = lockTarget(sim);
  const mag = Math.min(1, Math.hypot(input.moveX, input.moveZ));

  switch (s.name) {
    case 'move':
    case 'block': {
      if (tryActions(sim, input, mag)) return;
      if (input.blockHeld && !pc.exhausted) {
        if (s.name !== 'block') setState(p, 'block');
      } else if (s.name === 'block' && pc.parryTimer <= 0) setState(p, 'move');
      else if (s.name === 'move' && pc.parryTimer > 0) setState(p, 'block');
      locomote(sim, input, mag, target, dt);
      break;
    }
    case 'deflect':
      brake(p, dt);
      // A parry can be answered at once: every action cancels it.
      if (s.t > 0.05 && tryActions(sim, input, mag)) return;
      if (s.t >= s.dur) setState(p, input.blockHeld ? 'block' : 'move');
      break;
    case 'attack': updateAttack(sim, input, mag, target, dt); break;
    case 'dodge': {
      const D = dodgeOf(s.variant), k = clamp(s.t / (s.dur * 0.86), 0, 1);
      const v = ((D.distance * 2 * (1 - k)) / (s.dur * 0.86)) * (k < 1 ? 1 : 0);
      const yaw = p.yaw + Math.atan2(s.dirX!, s.dirZ!);
      p.vx = Math.sin(yaw) * v; p.vz = Math.cos(yaw) * v;
      if (s.variant && target) p.yaw = turnTo(p.yaw, yawTo(p.pos, target.pos), 6 * dt);
      if (pc.counter > 0 && s.t > PLAYER.dodge.perfectCancelAt && pc.take('light')) return startAttack(sim, 'counter', input, mag);
      if (s.t > D.cancelAt) {
        if (pc.take('light')) return startAttack(sim, lightAttack(pc, s.variant === 0), input, mag);
        if (pc.take('heavy')) return startAttack(sim, 'heavy', input, mag);
        if (input.blockHeld) return setState(p, 'block');
      }
      if (s.t >= s.dur) setState(p, 'move');
      break;
    }
    case 'heal':
      locomote(sim, { ...input, sprint: false }, mag * (PLAYER.heal.moveSpeed / PLAYER.jogSpeed), target, dt);
      if (!s.fired && s.t >= PLAYER.heal.applyAt) {
        s.fired = true; pc.heals--;
        p.hp = Math.min(p.maxHp, p.hp + PLAYER.heal.amount);
        sim.emit({ type: 'heal', actor: p.id });
      }
      if (s.t > 0.3 && !s.fired && tryDodge(sim, input, mag)) return;
      if (s.t >= s.dur) setState(p, 'move');
      break;
    case 'execute': {
      const t = sim.actor(s.otherId!);
      brake(p, dt, 60);
      if (t) {
        const y = yawTo(p.pos, t.pos), gap = dist2D(p.pos, t.pos) - (PLAYER.execution.spacing + (t.radius - 0.36));
        p.yaw = turnTo(p.yaw, y, 12 * dt);
        if (s.t < 0.3) { p.vx = Math.sin(y) * gap * 9; p.vz = Math.cos(y) * gap * 9; }
        if (!s.fired && s.t >= PLAYER.execution.impactAt) { s.fired = true; sim.executeImpact(p, t); }
      }
      if (s.t >= s.dur) { setState(p, 'move'); pc.invuln = 0.4; }
      break;
    }
    case 'interact':
      brake(p, dt);
      if (s.interactable) p.yaw = turnTo(p.yaw, Math.atan2(s.interactable.x - p.pos.x, s.interactable.z - p.pos.z), 6 * dt);
      if (s.t >= s.dur) { const i = s.interactable; setState(p, 'move'); if (i) sim.progress.finishInteract(i); }
      break;
    case 'traverse': updateTraverse(sim, p); break;
    case 'hit':
      brake(p, dt);
      if (s.t > s.dur * 0.62 && tryDodge(sim, input, mag)) return;
      if (s.t >= s.dur) setState(p, 'move');
      break;
    case 'knockdown':
      brake(p, dt);
      if (s.t > s.dur * 0.8 && tryDodge(sim, input, mag)) return;
      if (s.t >= s.dur) { setState(p, 'arise', PLAYER.hurt.arise); pc.invuln = PLAYER.hurt.arise + 0.15; }
      break;
    case 'arise':
      brake(p, dt);
      if (s.t > PLAYER.hurt.ariseCancelAt && tryDodge(sim, input, mag)) return;
      if (s.t > s.dur * 0.6 && (mag > 0.1 || input.blockHeld)) { if (!tryActions(sim, input, mag)) setState(p, 'move'); return; }
      if (s.t >= s.dur) setState(p, 'move');
      break;
    case 'jump': {
      if (s.fired) {
        // Down again. Anything the player wants to do takes over from the landing.
        brake(p, dt); if (tryActions(sim, input, mag)) return;
        if (mag > 0.1 || s.t - s.charge! > PLAYER.jump.landing) setState(p, 'move');
        break;
      }
      const y = moveYaw(input), top = Math.max(PLAYER.jogSpeed, Math.hypot(p.vx, p.vz)), k = Math.min(1, PLAYER.jump.airControl * dt / top);
      if (mag > 0.1) { p.vx += (Math.sin(y) * top * mag - p.vx) * k * 2; p.vz += (Math.cos(y) * top * mag - p.vz) * k * 2; if (!target) p.yaw = turnTo(p.yaw, y, 4 * dt); }
      if (s.t > 0.12 && p.grounded) { s.fired = true; s.charge = s.t; sim.emit({ type: 'land', actor: p.id, hard: s.t > 0.8 }); }
      break;
    }
    case 'ability':
      brake(p, dt);
      if (!s.fired && s.t >= ABILITIES[s.ability!].peak) { s.fired = true; sim.abilities.release(s.ability!); }
      if (s.t >= s.dur || (s.fired && s.t > s.dur * 0.75 && mag > 0.1)) setState(p, 'move');
      break;
    default:
      brake(p, dt);
      if (s.t >= s.dur) setState(p, 'move');
  }
  pc.recordSafe(sim, p, dt);
}

const brake = (p: Actor, dt: number, rate: number = PLAYER.decel) => {
  const v = Math.hypot(p.vx, p.vz);
  const k = v > 0 ? Math.max(0, v - rate * dt) / v : 0;
  p.vx *= k; p.vz *= k;
};

function locomote(sim: Simulation, input: InputFrame, mag: number, target: Actor | null, dt: number) {
  const p = sim.hero, pc = sim.player, blocking = p.state.name === 'block';
  const moving = mag > 0.08;
  pc.sprinting = moving && input.sprint && !blocking && !pc.exhausted && p.state.name === 'move';
  if (pc.sprinting) { pc.stamina = Math.max(0, pc.stamina - PLAYER.sprintStaminaPerSec * dt); pc.staminaDelay = 0.25; if (pc.stamina <= 0) pc.exhausted = true; }
  const strafing = (target && !pc.sprinting) || blocking;
  const top = blocking ? PLAYER.blockSpeed : pc.sprinting ? PLAYER.sprintSpeed : input.walk ? PLAYER.walkSpeed : target ? PLAYER.lockedSpeed : PLAYER.jogSpeed;
  const speed = moving ? top * mag : 0;

  if (strafing) {
    const y = moving ? moveYaw(input) : 0;
    const rate = (moving ? PLAYER.accel : PLAYER.decel) * dt;
    const tx = Math.sin(y) * speed, tz = Math.cos(y) * speed;
    const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz);
    const k = d > rate ? rate / d : 1;
    p.vx += dx * k; p.vz += dz * k;
    p.yaw = turnTo(p.yaw, target ? yawTo(p.pos, target.pos) : input.lookYaw, PLAYER.turnRate * dt);
  } else {
    // Unlocked: speed is carried along the facing, so turning has mass.
    const v = Math.hypot(p.vx, p.vz);
    if (moving) {
      const want = moveYaw(input), diff = Math.abs(wrap(want - p.yaw));
      p.yaw = turnTo(p.yaw, want, (pc.sprinting ? PLAYER.sprintTurnRate : PLAYER.turnRate) * dt);
      const eased = speed * (diff > 1.9 ? 0.25 : diff > 0.9 ? 0.7 : 1);
      const nv = approach(v, eased, (eased > v ? (pc.sprinting ? PLAYER.sprintAccel : PLAYER.accel) : PLAYER.decel) * dt);
      p.vx = Math.sin(p.yaw) * nv; p.vz = Math.cos(p.yaw) * nv;
    } else brake(p, dt);
  }
}

/** Everything Ade can start from a neutral state, in priority order. */
function tryActions(sim: Simulation, input: InputFrame, mag: number): boolean {
  const pc = sim.player, p = sim.hero;
  if (tryDodge(sim, input, mag)) return true;
  const victim = sim.executable();
  if (victim && (pc.has('interact') || pc.has('light'))) {
    pc.take('interact'); pc.take('light');
    startExecution(sim, victim);
    return true;
  }
  if (pc.take('light')) {
    if (!pc.exhausted) { startAttack(sim, lightAttack(pc), input, mag); return true; }
  }
  if (pc.take('heavy')) { if (!pc.exhausted) { startAttack(sim, 'heavy', input, mag); return true; } }
  if (pc.take('heal') && pc.heals > 0 && p.hp < p.maxHp) { setState(p, 'heal', PLAYER.heal.duration); return true; }
  if (pc.take('jump') && p.grounded && !pc.exhausted && p.state.name === 'move') {
    pc.spend(PLAYER.jump.stamina); setState(p, 'jump', 3); p.vy = PLAYER.jump.speed; p.grounded = false;
    sim.emit({ type: 'jump', actor: p.id }); return true;
  }
  if (pc.take('ability') && sim.abilities.tryUse()) return true;
  if (pc.has('interact') && sim.progress.tryInteract()) { pc.take('interact'); return true; }
  return false;
}

function tryDodge(sim: Simulation, input: InputFrame, mag: number): boolean {
  const pc = sim.player, p = sim.hero;
  if (!pc.has('dodge') || pc.exhausted) return false;
  pc.take('dodge');
  pc.spend(PLAYER.dodge.stamina);
  const locked = lockTarget(sim) && !pc.sprinting;
  pc.perfect = false;
  // Locked on: sidestep, sway back or roll in, keeping eyes on the foe. Otherwise roll where the stick points.
  const rel = mag > 0.1 ? wrap(moveYaw(input) - p.yaw) : Math.PI, off = Math.abs(rel);
  const v = mag > 0.1 && (!locked || off < 0.7) ? 0 : off > 2.4 ? 2 : 1;
  if (v === 0) p.yaw = moveYaw(input);
  setState(p, 'dodge', dodgeOf(v).duration, v === 0 ? { variant: 0, dirX: 0, dirZ: 1 } : { variant: v, dirX: mag > 0.1 ? Math.sin(rel) : 0, dirZ: mag > 0.1 ? Math.cos(rel) : -1 });
  p.kx = p.kz = 0;
  sim.emit({ type: 'dodge', actor: p.id });
  return true;
}

function startExecution(sim: Simulation, t: Actor) {
  const p = sim.hero;
  sim.player.combo = 0;
  sim.releaseToken(t);
  setState(p, 'execute', PLAYER.execution.duration, { otherId: t.id, variant: isElite(t) ? 1 : 0 });
  t.yaw = yawTo(t.pos, p.pos);
  setState(t, 'executed', PLAYER.execution.duration, { otherId: p.id });
  t.vx = t.vz = 0;
  sim.emit({ type: 'executeStart', attacker: p.id, target: t.id });
}

function startAttack(sim: Simulation, id: string, input: InputFrame, mag: number) {
  const p = sim.hero, pc = sim.player, atk = ATTACKS[id];
  pc.spend(atk.stamina);
  const chainIndex = LIGHT_CHAIN.indexOf(id as (typeof LIGHT_CHAIN)[number]);
  // An answer flows into the second half of the chain.
  pc.combo = chainIndex >= 0 ? chainIndex + 1 : id === 'riposte' || id === 'counter' ? 2 : 0;
  if (id === 'counter') pc.counter = 0;
  if (id === 'riposte') pc.riposte = 0;
  const t = softTarget(sim, mag > 0.1 ? moveYaw(input) : p.yaw);
  setState(p, 'attack', atk.windup + atk.active + atk.recovery, { attack: atk, charge: 0, otherId: t?.id, dirZ: t ? undefined : mag > 0.1 ? moveYaw(input) : p.yaw });
}

function updateAttack(sim: Simulation, input: InputFrame, mag: number, target: Actor | null, dt: number) {
  const p = sim.hero, pc = sim.player, s = p.state, atk = s.attack!;
  // Hold heavy to charge at the top of the swing.
  if (atk.id === 'heavy' && input.heavyHeld && s.t >= atk.windup - 0.06 && s.t < atk.windup && s.charge! < 0.7) {
    s.charge! += dt; s.t = atk.windup - 0.06;
    if (s.charge! >= 0.7) return startAttack(sim, 'judgment', input, mag);
  }
  const victim = (s.otherId !== undefined && sim.actor(s.otherId)) || target;
  if (s.t < atk.windup) p.yaw = turnTo(p.yaw, victim ? yawTo(p.pos, victim.pos) : s.dirZ ?? p.yaw, 11 * dt);
  lungeMotion(sim, p, atk, dt);
  if (!s.variant && s.t >= (atk.id === 'heavy' ? atk.windup - 0.05 : atk.windup * 0.72)) { s.variant = 1; sim.emit({ type: 'swing', actor: p.id, attack: atk.id, heavy: atk.reaction === 'heavy' }); }

  const after = s.t - atk.windup - atk.active;
  // Early windup and late recovery can be abandoned; the middle of a swing is a commitment.
  if ((s.t < atk.windup * 0.45 || after > 0.06) && tryDodge(sim, input, mag)) return;
  if (after >= atk.comboAt) {
    const victimNow = sim.executable();
    if (victimNow && (pc.has('interact') || pc.has('light'))) { pc.take('light'); pc.take('interact'); return startExecution(sim, victimNow); }
    if (!pc.exhausted && pc.take('light')) return startAttack(sim, pc.riposte > 0 || pc.counter > 0 ? lightAttack(pc) : LIGHT_CHAIN[pc.combo % 4], input, mag);
    if (!pc.exhausted && pc.take('heavy')) return startAttack(sim, pc.combo > HEAVY_BRANCH_FROM ? 'heavyBranch' : 'heavy', input, mag);
    if (input.blockHeld || pc.parryTimer > 0) return setState(p, 'block');
    if (after > atk.recovery * 0.72 && mag > 0.1) { pc.comboGrace = 0.25; return setState(p, 'move'); }
  }
  if (s.t >= s.dur) { pc.comboGrace = 0.3; setState(p, 'move'); }
}

/** Shared by player and enemies: carries the attacker through the blow without running over the target. */
export function lungeMotion(sim: Simulation, a: Actor, atk: AttackDef, dt: number) {
  // Ade arrives as the blade does. Enemies carry on through the blow, which is what makes them dodgeable.
  const mine = a.faction === 'player', from = atk.windup * (mine ? 0.35 : 0.6), to = atk.windup + atk.active * (mine ? 0.45 : 1), k = (a.state.t - from) / (to - from);
  if (k <= 0 || k >= 1) { brake(a, dt, 34); return; }
  if (a.state.travel === undefined) {
    // Close exactly the distance that is left, so the blow lands at its best reach and the feet never overrun.
    const t = a.faction === 'player' && a.state.otherId !== undefined ? sim.actor(a.state.otherId) : undefined;
    // A foe already stepping away is met where it will be, not where it was.
    const away = t ? Math.max(0, ((t.pos.x - a.pos.x) * t.vx + (t.pos.z - a.pos.z) * t.vz) / (dist2D(a.pos, t.pos) || 1)) * (atk.windup - a.state.t) * sim.clock.world : 0;
    a.state.travel = t ? Math.min(atk.lunge * 1.6, Math.max(0.12, away + dist2D(a.pos, t.pos) - PLAYER.strikeDistance - (t.radius - 0.36))) : atk.lunge;
  }
  let v = ((a.state.travel * Math.PI) / 2) * Math.sin(k * Math.PI) / (to - from);
  for (const o of sim.actors) {
    if (o === a || !alive(o) || !isHostile(a, o)) continue;
    const gap = dist2D(a.pos, o.pos) - a.radius - o.radius;
    if (gap < (mine ? PLAYER.strikeDistance - 0.72 : 0.55) && Math.abs(wrap(yawTo(a.pos, o.pos) - a.yaw)) < 0.9) v = 0;
  }
  a.vx = Math.sin(a.yaw) * v; a.vz = Math.cos(a.yaw) * v;
}

function softTarget(sim: Simulation, yaw: number): Actor | null {
  const locked = lockTarget(sim);
  if (locked) return dist2D(locked.pos, sim.hero.pos) < 7 ? locked : null;
  let best: Actor | null = null, score = Infinity;
  for (const e of sim.actors) {
    if (e.faction !== 'enemy' || !alive(e)) continue;
    const d = dist2D(e.pos, sim.hero.pos), off = Math.abs(wrap(yawTo(sim.hero.pos, e.pos) - yaw));
    if (d > PLAYER.softTarget.range || off > PLAYER.softTarget.halfAngle) continue;
    const v = d + off * 1.6;
    if (v < score) { score = v; best = e; }
  }
  return best;
}

export const lockTarget = (sim: Simulation) => (sim.player.lockId === null ? null : sim.actor(sim.player.lockId) ?? null);
const lockable = (sim: Simulation, e: Actor) => e.faction === 'enemy' && alive(e) && e.state.name !== 'dormant' && Math.abs(e.pos.y - sim.hero.pos.y) < 5;

function updateLock(sim: Simulation, input: InputFrame) {
  const pc = sim.player, p = sim.hero, cur = lockTarget(sim);
  const pick = (range: number, half: number, except?: Actor) => {
    let best: Actor | null = null, score = Infinity;
    for (const e of sim.actors) {
      if (!lockable(sim, e) || e === except) continue;
      const d = dist2D(e.pos, p.pos), off = Math.abs(wrap(yawTo(p.pos, e.pos) - input.lookYaw));
      if (d > range || off > half) continue;
      const v = d * 0.5 + off * 6;
      if (v < score) { score = v; best = e; }
    }
    return best;
  };
  if (pc.take('lock')) { pc.lockId = cur ? null : pick(LOCK_ON.range, LOCK_ON.halfAngle)?.id ?? null; return; }
  if (!cur) { pc.lockId = null; return; }
  if (!alive(cur) || (cur.brain && cur.hp <= 0 && cur.state.name === 'executed' && !isElite(cur))) {
    pc.lockId = sim.actors.some((e) => engaged(e) && alive(e)) ? pick(LOCK_ON.autoSwitchRange, Math.PI, cur)?.id ?? null : null;
    return;
  }
  if (dist2D(cur.pos, p.pos) > LOCK_ON.breakRange) { pc.lockId = null; return; }
  const side = pc.take('lockNext') ? 1 : pc.take('lockPrev') ? -1 : 0;
  if (side) {
    const from = yawTo(p.pos, cur.pos);
    let best: Actor | null = null, score = Infinity;
    for (const e of sim.actors) {
      if (!lockable(sim, e) || e === cur || dist2D(e.pos, p.pos) > LOCK_ON.range) continue;
      // Screen-right is clockwise, which is decreasing yaw.
      const off = -wrap(yawTo(p.pos, e.pos) - from) * side;
      if (off > 0 && off < score) { score = off; best = e; }
    }
    if (best) pc.lockId = best.id;
  }
}

function updateTraverse(sim: Simulation, p: Actor) {
  const s = p.state, l = s.link!, a = s.reverse ? l.to : l.from, b = s.reverse ? l.from : l.to;
  const k = clamp(s.t / s.dur, 0, 1);
  p.vx = p.vz = p.vy = 0;
  if (!s.fired) { s.fired = true; s.dirX = p.pos.x; s.dirZ = p.pos.z; s.charge = p.pos.y; }
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const drop = l.kind === 'climb' && s.reverse;
  p.yaw = turnTo(p.yaw, yaw, 0.2);
  let h: number, y: number;
  if (l.kind === 'leap') {
    h = clamp((k - 0.2) / 0.56, 0, 1);
    y = s.charge! + (b.y - s.charge!) * h + Math.sin(h * Math.PI) * 0.95;
  } else if (drop) {
    h = clamp(k / 0.45, 0, 1);
    y = s.charge! + (b.y - s.charge!) * clamp((k - 0.3) / 0.4, 0, 1) ** 2;
  } else {
    h = clamp((k - 0.62) / 0.38, 0, 1);
    y = s.charge! + (b.y - s.charge!) * (1 - (1 - clamp((k - 0.18) / 0.6, 0, 1)) ** 2);
  }
  p.pos.x = s.dirX! + (b.x - s.dirX!) * h; p.pos.z = s.dirZ! + (b.z - s.dirZ!) * h; p.pos.y = y;
  sim.physics.place(p);
  if (k >= 1) { p.grounded = true; setState(p, 'move'); }
}

