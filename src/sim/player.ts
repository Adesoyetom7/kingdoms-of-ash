import { ABILITIES } from '../config/abilities';
import { ARMS, ARSENAL, BOW, TAKEDOWN, type Arm, type Awakened } from '../config/arsenal';
import { ATTACKS, HEAVY_BRANCH_FROM, type AttackDef } from '../config/attacks';
import { AIM, PLAYER, STONE } from '../config/tuning';
import { alive, isElite, isHostile } from './combat';
import { approach, clamp, dist2D, turnTo, wrap, yawTo } from './math';
import type { Simulation } from './simulation';
import { setState } from './state';
import { aimTarget, lockTarget, strikeTarget, updateAim } from './targeting';
import { jumpSpeed, linkAhead, startLink, updateTraverse } from './traversal';
import type { ActionName, Actor, InputFrame } from './types';

/** Player-only resources and timers. The body itself is an ordinary Actor. */
export class PlayerControl {
  /** The ancestors' blessing. A yes or a no, never a sum, so it cannot be had twice. */
  blessed = false;
  get maxStamina(): number { return this.blessed ? PLAYER.blessing.maxStamina : PLAYER.maxStamina; }
  /** The awakened sword, when it is the one in his hand. */
  get awakened(): Awakened | null { return this.blessed ? ARSENAL[this.weapon].awakened ?? null : null; }
  stamina: number = PLAYER.maxStamina;
  staminaDelay = 0;
  heals: number = PLAYER.heal.charges;
  parryTimer = 0;
  parryCount = 0;
  riposte = 0;
  /** Time left in which a light attack is the counter to a perfect dodge. */
  counter = 0;
  perfect = false;
  /** What is in his hands, and everything he has earned. Both survive death. */
  weapon: Arm = 'fists'; readonly owned = new Set<Arm>(['fists']);
  arrows = 0;
  /** Moving low and quietly. */
  crouching = false;
  /** Seconds left of putting one weapon away for another, and seconds until the next arrow is on the string. */
  swap = 0; nock = 0; /** Seconds until he has another stone to throw. */ stone = 0;
  focus = 0;
  invuln = 0;
  /** Hard lock: chosen with a key, held until it is let go. */
  lockId: number | null = null;
  /** Soft target: chosen for the player while there is someone to fight. It never steers the feet. */
  aimId: number | null = null;
  /** Seconds a target picked by hand stays picked, and seconds the current one has been out of sight. */
  aimHeld = 0; aimLost = 0; aimLook = 0;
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

  give(a: Arm) { this.owned.add(a); this.weapon = a; this.swap = 0.35; if (a === 'bow') this.arrows = Math.max(this.arrows, BOW.first); }
  /** Keeps what was earned when a new life begins. */
  inherit(o: PlayerControl) { this.blessed = o.blessed; this.stamina = this.maxStamina; for (const a of o.owned) this.owned.add(a); this.weapon = o.weapon; this.arrows = o.owned.has('bow') ? Math.max(o.arrows, BOW.rest) : 0; return this; }

  tick(dt: number, p: Actor) {
    for (const [k, v] of this.buffer) v - dt <= 0 ? this.buffer.delete(k) : this.buffer.set(k, v - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.riposte = Math.max(0, this.riposte - dt);
    this.counter = Math.max(0, this.counter - dt);
    this.focus = Math.max(0, this.focus - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.comboGrace = Math.max(0, this.comboGrace - dt);
    this.stone = Math.max(0, this.stone - dt); this.sinceBlock += dt; this.swap = Math.max(0, this.swap - dt); if (p.state.name !== 'aim' || !p.state.fired) this.nock = Math.max(0, this.nock - dt);
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) {
      this.stamina = Math.min(this.maxStamina, this.stamina + (p.state.name === 'block' ? PLAYER.staminaRegenBlocking : PLAYER.staminaRegen) * dt);
      if (this.stamina > 25) this.exhausted = false;
    }
  }
  spend(n: number) {
    this.stamina = Math.max(0, this.stamina - n * (this.awakened?.stamina ?? 1));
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
const movesOf = (pc: PlayerControl) => ARSENAL[pc.weapon].moves;
/** The one light button reads the moment: counter, riposte, running lunge, or the next blow of the chain. */
function lightAttack(pc: PlayerControl, rolled = false): string {
  const M = movesOf(pc);
  if (pc.counter > 0) return M.counter;
  if (pc.riposte > 0) return M.riposte;
  if (pc.sprinting || rolled) return M.lunge;
  return M.light[pc.comboGrace > 0 ? pc.combo % M.light.length : 0];
}
const moveYaw = (i: InputFrame) => Math.atan2(i.moveX, i.moveZ);

export function updatePlayer(sim: Simulation, input: InputFrame, dt: number) {
  const p = sim.hero, pc = sim.player, s = p.state;
  for (const a of Object.keys(input.pressed) as ActionName[]) if (input.pressed[a]) pc.press(a);
  pc.tick(dt, p);
  s.t += dt;
  updateAim(sim, input, dt);
  // With the bow in hand the same button draws it instead.
  if (pc.take('block') && pc.weapon !== 'bow') pc.raiseGuard();
  choose(pc, p);

  const target = lockTarget(sim);
  const mag = Math.min(1, Math.hypot(input.moveX, input.moveZ));

  switch (s.name) {
    case 'move':
    case 'block': {
      if (tryActions(sim, input, mag)) return;
      if (input.blockHeld && !pc.exhausted && pc.weapon !== 'bow') {
        if (s.name !== 'block') setState(p, 'block');
      } else if (s.name === 'block' && pc.parryTimer <= 0) setState(p, 'move');
      else if (s.name === 'move' && pc.parryTimer > 0) setState(p, 'block');
      locomote(sim, input, mag, target, dt);
      break;
    }
    case 'aim': updateBow(sim, input, mag, dt); break;
    case 'takedown': {
      brake(p, dt, 60); const t = sim.actor(s.otherId!);
      if (t) {
        const y = yawTo(p.pos, t.pos), gap = dist2D(p.pos, t.pos) - TAKEDOWN.spacing; p.yaw = turnTo(p.yaw, y, 11 * dt);
        if (s.t < TAKEDOWN.impactAt) { p.vx = Math.sin(y) * clamp(gap * 7, -2.5, 3.5); p.vz = Math.cos(y) * clamp(gap * 7, -2.5, 3.5); }
        if (!s.fired && s.t >= TAKEDOWN.impactAt) { s.fired = true; sim.takedownImpact(p, t); }
      }
      if (s.t >= s.dur || (s.fired && s.t > s.dur * 0.7 && mag > 0.1)) setState(p, 'move');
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
      if (pc.counter > 0 && s.t > PLAYER.dodge.perfectCancelAt && pc.take('light')) return startAttack(sim, movesOf(pc).counter, input, mag);
      if (s.t > D.cancelAt) {
        if (pc.take('light')) return startAttack(sim, lightAttack(pc, s.variant === 0), input, mag);
        if (pc.take('heavy')) return startAttack(sim, movesOf(pc).heavy, input, mag);
        if (input.blockHeld) return pc.weapon === 'bow' ? void draw(sim) : setState(p, 'block');
      }
      if (s.t >= s.dur) setState(p, 'move');
      break;
    }
    case 'heal':
      locomote(sim, { ...input, sprint: false }, mag, target, dt, PLAYER.heal.moveSpeed);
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
    case 'scene': p.vx = p.vz = 0; return;
    case 'interact':
      brake(p, dt);
      if (s.interactable) p.yaw = turnTo(p.yaw, Math.atan2(s.interactable.x - p.pos.x, s.interactable.z - p.pos.z), 6 * dt);
      // Something picked up is his from the moment the hand closes on it, not when he has straightened up.
      if (s.variant === 3 && !s.fired && s.t >= s.dur * 0.42) { s.fired = true; sim.progress.finishInteract(s.interactable!); }
      if (s.t >= s.dur) { const i = s.interactable, done = s.fired; setState(p, 'move'); if (i && !done) sim.progress.finishInteract(i); }
      break;
    case 'traverse': updateTraverse(sim, p, dt); break;
    case 'hit':
      brake(p, dt);
      if (s.t > s.dur * 0.62 && tryDodge(sim, input, mag)) return;
      // The guard comes up as soon as the feet do, so the second blow of a string can be stopped.
      if (s.t > s.dur * 0.62 && pc.weapon !== 'bow' && !pc.exhausted && (input.blockHeld || pc.parryTimer > 0)) { setState(p, 'block'); return; }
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
      const y = moveYaw(input), top = s.held ?? PLAYER.walkSpeed, k = Math.min(1, PLAYER.jump.airControl * dt / Math.max(top, 1));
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

const brake = (p: Actor, dt: number, rate: number = PLAYER.decel.combat) => {
  const v = Math.hypot(p.vx, p.vz);
  const k = v > 0 ? Math.max(0, v - rate * dt) / v : 0;
  p.vx *= k; p.vz *= k;
};

/** `limit` holds him to a slower pace than any of his own: drinking, or a drawn bow. */
function locomote(sim: Simulation, input: InputFrame, mag: number, target: Actor | null, dt: number, limit = Infinity) {
  const p = sim.hero, pc = sim.player, blocking = p.state.name === 'block', aiming = p.state.name === 'aim', moving = mag > 0.08;
  pc.sprinting = moving && input.sprint && !blocking && !pc.exhausted && p.state.name === 'move';
  if (pc.sprinting) { pc.crouching = false; if (sim.inCombat) { pc.stamina = Math.max(0, pc.stamina - PLAYER.runStaminaPerSec * dt); pc.staminaDelay = 0.25; if (pc.stamina <= 0) pc.exhausted = true; } }
  // Whoever is being fought is faced, so steps become sidesteps and backsteps. Running turns him loose again.
  const foe = target ?? aimTarget(sim), facing = foe && !pc.sprinting && !pc.crouching && (target || dist2D(p.pos, foe.pos) < PLAYER.faceWithin) ? foe : null, squared = !!facing || blocking || aiming;
  const gait = pc.sprinting ? 'run' : squared || sim.inCombat ? 'combat' : 'walk';
  const top = Math.min(limit, aiming ? PLAYER.aimSpeed : blocking ? PLAYER.blockSpeed : pc.sprinting ? PLAYER.runSpeed : pc.crouching ? PLAYER.crouchSpeed : gait === 'combat' ? PLAYER.combatSpeed : PLAYER.walkSpeed);
  const speed = moving ? top * mag : 0, v = Math.hypot(p.vx, p.vz);
  // Coming down from a run he slows the way a runner does, whatever he slows to.
  const gain = PLAYER.accel[gait], lose = gait === 'combat' ? PLAYER.decel.combat : v > PLAYER.combatSpeed ? PLAYER.decel.run : PLAYER.decel.walk;

  if (squared) {
    const y = moving ? moveYaw(input) : 0, rate = (moving ? gain : lose) * dt, dx = Math.sin(y) * speed - p.vx, dz = Math.cos(y) * speed - p.vz, d = Math.hypot(dx, dz), k = d > rate ? rate / d : 1;
    p.vx += dx * k; p.vz += dz * k;
    // A raised guard meets whoever is being fought, wherever the camera points. A drawn bow goes where the player looks.
    p.yaw = turnTo(p.yaw, aiming || !foe ? input.lookYaw : yawTo(p.pos, foe.pos), (aiming ? 16 : PLAYER.turnRate.combat) * dt);
  } else if (moving) {
    // Out of a fight speed is carried along the facing, so turning has mass.
    const want = moveYaw(input), diff = Math.abs(wrap(want - p.yaw)), still = v < 0.4;
    p.yaw = turnTo(p.yaw, want, PLAYER.turnRate[gait] * (still ? 1.35 : 1) * dt);
    const eased = speed * (diff > 1.9 ? 0.25 : diff > 0.9 ? 0.7 : 1), nv = approach(v, eased, (eased > v ? gain : lose) * dt);
    p.vx = Math.sin(p.yaw) * nv; p.vz = Math.cos(p.yaw) * nv;
  } else {
    brake(p, dt, lose);
    // Standing in a fight, Ade squares up to the foe. Any step the player takes overrules it.
    const near = aimTarget(sim);
    if (near && dist2D(p.pos, near.pos) < AIM.squareUp && Math.hypot(p.vx, p.vz) < 0.5) p.yaw = turnTo(p.yaw, yawTo(p.pos, near.pos), AIM.squareUpTurn * dt);
  }
}

/** Number keys pick a weapon. It changes hands at once in the rules and takes a moment to see. */
function choose(pc: PlayerControl, p: Actor) {
  ARMS.forEach((a, i) => {
    if (!pc.take(`arm${i + 1}` as ActionName) || !pc.owned.has(a) || pc.weapon === a) return;
    if (!['move', 'block', 'aim'].includes(p.state.name)) return; pc.weapon = a; pc.swap = 0.35; pc.combo = 0; pc.comboGrace = 0; if (p.state.name !== 'move') setState(p, 'move');
  });
}

// ---- The bow ----
function draw(sim: Simulation, tapped = false) {
  const pc = sim.player; if (pc.arrows <= 0) { if (tapped) sim.emit({ type: 'dry' }); return false; }
  pc.sprinting = false; setState(sim.hero, 'aim', Infinity, { charge: 0, variant: tapped ? 1 : 0 }); sim.emit({ type: 'draw', actor: sim.hero.id }); return true;
}
/** Held: he draws and holds, and the light button lets go. Tapped: he draws, shoots and lowers it by himself. */
function updateBow(sim: Simulation, input: InputFrame, mag: number, dt: number) {
  const p = sim.hero, pc = sim.player, s = p.state; if (input.aim) sim.aimPoint = input.aim;
  if (tryDodge(sim, input, mag)) return;
  locomote(sim, { ...input, sprint: false }, mag, null, dt);
  const ready = pc.nock <= 0 && pc.arrows > 0;
  if (ready) { if (!s.fired) s.charge = Math.min(1, s.charge! + dt / BOW.draw); else { s.fired = false; s.charge = 0; sim.emit({ type: 'draw', actor: p.id }); } } else if (s.fired) pc.nock = Math.max(0, pc.nock - dt);
  // A click before the string is far enough back is not lost: he shoots as soon as it is.
  if (!s.variant && ready && !s.fired && pc.take('light')) s.wanted = true;
  const loose = s.variant ? s.charge! >= 1 : s.charge! >= BOW.least && !!s.wanted;
  if (loose && !s.fired) { sim.looseArrow(p, s.charge!); pc.arrows--; pc.nock = BOW.again; s.fired = true; s.wanted = false; s.charge = 0; s.held = s.t; if (pc.arrows === 0) sim.emit({ type: 'dry' }); if (s.variant) s.variant = 2; }
  if (pc.take('heavy')) return startAttack(sim, movesOf(pc).heavy, input, mag);
  const done = s.fired && s.t - (s.held ?? 0) > 0.3;
  if (input.blockHeld) { if (s.variant === 2) s.variant = 0; if (s.fired && pc.arrows <= 0 && done) setState(p, 'move'); return; }
  if (s.variant === 1 ? pc.arrows <= 0 : s.variant === 2 || s.fired ? done : s.t > 0.12) setState(p, 'move');
}

/** Everything Ade can start from a neutral state, in priority order. */
function tryActions(sim: Simulation, input: InputFrame, mag: number): boolean {
  const pc = sim.player, p = sim.hero;
  if (tryDodge(sim, input, mag)) return true;
  const prey = sim.takedownTarget();
  if (prey && (pc.has('interact') || (pc.has('light') && pc.crouching))) { pc.take('interact'); pc.take('light'); return startTakedown(sim, prey); }
  const victim = sim.executable();
  if (victim && (pc.has('interact') || pc.has('light'))) {
    pc.take('interact'); pc.take('light');
    startExecution(sim, victim);
    return true;
  }
  // A press in the instant he leaves the ground waits in the buffer until his feet are back under him.
  if (pc.weapon === 'bow' && !p.grounded) { /* wait */ } else if (pc.weapon === 'bow') {
    // Too close for the string, the same press strikes with the free hand.
    const foe = pc.has('light') && !input.blockHeld ? aimTarget(sim) : null, near = foe && dist2D(p.pos, foe.pos) < 2.1;
    if (!near && pc.nock <= 0 && pc.take('light') && draw(sim, true)) return true;
    if (input.blockHeld && pc.arrows > 0 && p.state.name === 'move' && draw(sim)) return true;
    if (near && pc.take('light') && !pc.exhausted) { startAttack(sim, lightAttack(pc), input, mag); return true; }
  } else if (pc.take('light')) {
    if (!pc.exhausted) { startAttack(sim, lightAttack(pc), input, mag); return true; }
  }
  if (pc.take('heavy')) { if (!pc.exhausted) { startAttack(sim, movesOf(pc).heavy, input, mag); return true; } }
  if (pc.take('crouch')) { pc.crouching = !pc.crouching; sim.emit({ type: 'crouch', on: pc.crouching }); }
  if (pc.stone <= 0 && pc.take('throw') && !sim.inCombat) { pc.stone = STONE.rest; sim.throwStone(); }
  if (pc.take('heal') && pc.heals > 0 && p.hp < p.maxHp) { setState(p, 'heal', PLAYER.heal.duration); return true; }
  if (p.grounded && pc.take('jump') && !pc.exhausted && p.state.name === 'move') {
    const yaw = mag > 0.1 ? moveYaw(input) : p.yaw, link = linkAhead(sim, yaw); if (link && startLink(sim, link)) return true;
    const v = Math.hypot(p.vx, p.vz), most = jumpSpeed(sim, mag > 0.1 ? yaw : Math.atan2(p.vx, p.vz), v);
    if (most !== null || (mag <= 0.1 && v < 0.5)) {
      const k = v > 0.01 ? Math.min(1, (most ?? 0) / v) : 0; p.vx *= k; p.vz *= k;
      // `held` caps the speed in the air for the whole jump, so steering cannot undo a jump that was held back.
      pc.spend(PLAYER.jump.stamina); setState(p, 'jump', 3, { held: k < 0.98 && most !== null && v > 0.5 ? most : Math.max(PLAYER.combatSpeed, v) }); p.vy = PLAYER.jump.speed; p.grounded = false;
      sim.emit({ type: 'jump', actor: p.id }); return true;
    }
  }
  if (tryPower(sim, input, mag)) return true;
  if (pc.has('interact') && sim.progress.tryInteract()) { pc.take('interact'); return true; }
  return false;
}

/** Ancestral Wrath and whatever follows it. A power that is a blow is struck with the Oathkeeper, which comes to his hand for it. */
function tryPower(sim: Simulation, input: InputFrame, mag: number): boolean {
  const pc = sim.player, id = sim.abilities.selected, atk = ABILITIES[id].attack; if (!sim.hero.grounded || !pc.take('ability')) return false;
  if (atk && !pc.owned.has('oathkeeper')) return false; if (!sim.abilities.tryUse(id)) return false; if (!atk) return true;
  if (pc.weapon !== 'oathkeeper') { pc.weapon = 'oathkeeper'; pc.swap = 0.35; }
  startAttack(sim, atk, input, mag); sim.hero.state.ability = id;
  // Nothing can stop him while the gold gathers and goes.
  pc.invuln = Math.max(pc.invuln, ATTACKS[atk].windup + ATTACKS[atk].active + 0.1); return true;
}

function tryDodge(sim: Simulation, input: InputFrame, mag: number): boolean {
  const pc = sim.player, p = sim.hero;
  if (!pc.has('dodge') || pc.exhausted) return false;
  pc.take('dodge'); pc.crouching = false;
  pc.spend(PLAYER.dodge.stamina);
  const near = aimTarget(sim), locked = near && !pc.sprinting && (lockTarget(sim) || dist2D(p.pos, near.pos) < PLAYER.faceWithin);
  pc.perfect = false;
  // Locked on: sidestep, sway back or roll in, keeping eyes on the foe. Otherwise roll where the stick points.
  const rel = mag > 0.1 ? wrap(moveYaw(input) - p.yaw) : Math.PI, off = Math.abs(rel);
  const v = mag > 0.1 && (!locked || off < 0.7) ? 0 : off > 2.4 ? 2 : 1;
  if (v === 0 && mag > 0.1) p.yaw = moveYaw(input);
  setState(p, 'dodge', dodgeOf(v).duration, v === 0 ? { variant: 0, dirX: 0, dirZ: 1 } : { variant: v, dirX: mag > 0.1 ? Math.sin(rel) : 0, dirZ: mag > 0.1 ? Math.cos(rel) : -1 });
  p.kx = p.kz = 0;
  sim.emit({ type: 'dodge', actor: p.id });
  return true;
}

function startTakedown(sim: Simulation, t: Actor) {
  const p = sim.hero; p.vx = p.vz = 0; sim.releaseToken(t);
  setState(p, 'takedown', TAKEDOWN.duration, { otherId: t.id, variant: ARSENAL[sim.player.weapon].blade ? 1 : 0 });
  t.vx = t.vz = 0; setState(t, 'executed', TAKEDOWN.duration, { otherId: p.id, variant: 2 });
  sim.emit({ type: 'takedown', attacker: p.id, target: t.id }); return true;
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
  pc.spend(atk.stamina); pc.crouching = false;
  const M = movesOf(pc), chainIndex = M.light.indexOf(id);
  // An answer flows into the second half of the chain.
  pc.combo = chainIndex >= 0 ? chainIndex + 1 : id === M.riposte || id === M.counter ? 2 : 0;
  if (id === M.counter) pc.counter = 0;
  if (id === M.riposte) pc.riposte = 0;
  const t = strikeTarget(sim, input.lookYaw, mag > 0.3 ? moveYaw(input) : null);
  if (t) pc.aimId = t.id;
  setState(p, 'attack', atk.windup + atk.active + atk.recovery, { attack: atk, charge: 0, otherId: t?.id, dirZ: t ? undefined : mag > 0.1 ? moveYaw(input) : p.yaw });
}

function updateAttack(sim: Simulation, input: InputFrame, mag: number, target: Actor | null, dt: number) {
  const p = sim.hero, pc = sim.player, s = p.state, atk = s.attack!, M = movesOf(pc);
  // Hold heavy to charge at the top of the swing.
  if (atk.id === 'heavy' && input.heavyHeld && s.t >= atk.windup - 0.06 && s.t < atk.windup && s.charge! < 0.7) {
    s.charge! += dt; s.t = atk.windup - 0.06;
    if (s.charge! >= 0.7 && M.held) return startAttack(sim, M.held, input, mag);
  }
  const victim = (s.otherId !== undefined && sim.actor(s.otherId)) || target;
  if (s.t < atk.windup) {
    const want = victim ? yawTo(p.pos, victim.pos) : s.dirZ ?? p.yaw, off = Math.abs(wrap(want - p.yaw));
    p.yaw = turnTo(p.yaw, want, clamp(off / 0.13, AIM.turn[0], AIM.turn[1]) * dt);
    // A foe behind: the blow waits at the top of the swing for the body to come round, never longer than a moment.
    if (off > AIM.wait.angle && s.t > atk.windup * 0.45 && (s.held ?? 0) < AIM.wait.most) { s.held = (s.held ?? 0) + dt; s.t -= dt; }
  }
  lungeMotion(sim, p, atk, dt);
  if (s.ability && !s.fired && s.t >= atk.windup) { s.fired = true; sim.clock.play('wrath'); sim.abilities.release(s.ability); }
  if (!s.variant && s.t >= (atk.id === 'heavy' ? atk.windup - 0.05 : atk.windup * 0.72)) { s.variant = 1; sim.emit({ type: 'swing', actor: p.id, attack: atk.id, heavy: atk.reaction === 'heavy' }); }

  const after = s.t - atk.windup - atk.active;
  // Early windup and late recovery can be abandoned; the middle of a swing is a commitment.
  if (((s.t < atk.windup * 0.5 && !s.ability) || after > 0.01) && tryDodge(sim, input, mag)) return;
  // A guard may come up as soon as the edge has passed, which is what makes a parry out of an attack possible.
  if (after > 0.04 && pc.weapon !== 'bow' && pc.parryTimer > 0) return setState(p, 'block');
  if (after >= atk.comboAt) {
    if (tryPower(sim, input, mag)) return;
    const victimNow = sim.executable();
    if (victimNow && (pc.has('interact') || pc.has('light'))) { pc.take('light'); pc.take('interact'); return startExecution(sim, victimNow); }
    if (!pc.exhausted && pc.take('light')) return startAttack(sim, pc.riposte > 0 || pc.counter > 0 ? lightAttack(pc) : M.light[pc.combo % M.light.length], input, mag);
    if (!pc.exhausted && pc.take('heavy')) return startAttack(sim, pc.combo > HEAVY_BRANCH_FROM ? M.branch : M.heavy, input, mag);
    if (input.blockHeld || pc.parryTimer > 0) return pc.weapon === 'bow' ? setState(p, 'move') : setState(p, 'block');
    if (after > atk.recovery * 0.62 && mag > 0.1) { pc.comboGrace = 0.25; return setState(p, 'move'); }
  }
  if (s.t >= s.dur) { pc.comboGrace = 0.3; setState(p, 'move'); }
}

/** How far from a foe's middle a blow lands best. Fists need to be closer than steel. */
const strikeAt = (a: AttackDef) => a.close ?? PLAYER.strikeDistance;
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
    a.state.travel = t ? Math.min(atk.lunge * 1.6, Math.max(0.12, away + dist2D(a.pos, t.pos) - strikeAt(atk) - (t.radius - 0.36))) : atk.lunge;
  }
  let v = ((a.state.travel * Math.PI) / 2) * Math.sin(k * Math.PI) / (to - from);
  for (const o of sim.actors) {
    if (o === a || !alive(o) || !isHostile(a, o)) continue;
    const gap = dist2D(a.pos, o.pos) - a.radius - o.radius;
    if (gap < (mine ? strikeAt(atk) - 0.72 : 0.55) && Math.abs(wrap(yawTo(a.pos, o.pos) - a.yaw)) < 0.9) v = 0;
  }
  // Still coming round: the feet wait, so Ade never slides sideways past the foe.
  const aim = mine && a.state.otherId !== undefined ? sim.actor(a.state.otherId) : undefined;
  if (aim) v *= clamp(Math.cos(wrap(yawTo(a.pos, aim.pos) - a.yaw)) * 1.5, 0, 1);
  a.vx = Math.sin(a.yaw) * v; a.vz = Math.cos(a.yaw) * v;
}
