import { ARSENAL, TAKEDOWN, type Arm } from '../config/arsenal';
import { ENEMIES, RESURRECTION } from '../config/enemies';
import { ENEMY_AI, GROUP, PLAYER, SIM, SLEEP, STONE, TIME } from '../config/tuning';
import { levelColliders } from '../level/colliders';
import { buildTerrainMesh, terrainHeight } from '../level/terrain';
import type { Cutscene, LevelDef, SceneAct, Spawn, Vec3 } from '../level/types';
import { Abilities } from './abilities';
import { Archery } from './archery';
import { alive, canExecute, floorOf, isElite, push, resolveAttacks, wound } from './combat';
import { createBrain, engaged, hear, RISING, setMode, updateEnemy } from './enemy';
import { Nav } from './nav';
import { clamp, dist2D, rng, turnTo, wrap, yawTo } from './math';
import { initPhysics, Physics } from './physics';
import { PlayerControl, updatePlayer } from './player';
import { Progress } from './progress';
import { setState } from './state';
import { TimeDilation } from './timeDilation';
import { emptyInput, type Actor, type InputFrame, type SimEvent } from './types';

/**
 * The whole game, with no rendering in it. Call step() at a fixed rate with an InputFrame, read actor
 * state, drain events. It runs the same in the browser and in Node, which is how the tests play it.
 */
export class Simulation {
  actors: Actor[] = [];
  hero!: Actor;
  player = new PlayerControl();
  /** The only thing that may change the speed of time. */
  readonly clock = new TimeDilation();
  readonly abilities = new Abilities(this);
  readonly archery = new Archery(this);
  /** What the reticle rests on while a bow is drawn. */
  aimPoint: Vec3 | null = null;
  /** Runs after each step. The training ground uses it; the story does not. */
  afterStep?: (dt: number) => void;
  progress: Progress;
  physics: Physics;
  readonly nav: Nav;
  /** Which way the camera looks, so that attacks from outside the view can be held back. */
  lookYaw = Math.PI;
  time = 0;
  /** Set while a camera shot owns the screen. Ade ignores input and cannot be hurt. */
  cutscene: { def: Cutscene; t: number; dur: number; done: () => void; /** When a first press asked to skip a long one; a second press does it. */ asked: number; act: number; cue: number; walk: number; run: boolean; /** Soldiers lent to the scene. */ lent: Set<Actor> } | null = null;
  inCombat = false;
  readonly gateY: number;
  /** Everyone who has been killed for good, by the name of the spawn. */
  readonly fallen = new Set<string>();

  private events: SimEvent[] = [];
  private nextId = 1;
  private tokenCooldown = 0;
  private acc = 0;
  private deadT = 0;
  random: () => number;

  static async create(level: LevelDef, seed = 7) {
    await initPhysics();
    return new Simulation(level, seed);
  }

  private constructor(readonly level: LevelDef, seed: number) {
    this.random = rng(seed);
    this.physics = new Physics(buildTerrainMesh(), levelColliders(level));
    this.nav = new Nav(this.physics);
    const g = level.gate;
    this.gateY = terrainHeight(g.x, g.z) + g.height / 2 - 0.1;
    this.physics.addMover('gate', { shape: 'box', x: g.x, y: this.gateY, z: g.z, hx: g.width / 2, hy: g.height / 2, hz: 0.3, yaw: 0 });
    for (const a of level.arenas) a.seals.forEach((q, i) => { const id = `seal:${a.id}:${i}`, y = this.sealY(a, i); this.physics.addMover(id, { shape: 'box', x: q.x, y, z: q.z, hx: q.half + 1.5, hy: 4, hz: 0.4, yaw: 0 }); this.physics.setMover(id, y, false); });
    for (const b of level.barriers) {
      const id = `way:${b.id}`; if (b.look !== 'bridge') { this.physics.addMover(id, { shape: 'box', x: b.x, y: b.y + b.h / 2 + 4, z: b.z, hx: b.w / 2, hy: b.h / 2 + 5, hz: 0.45, yaw: 0 }); continue; }
      // Until it comes down a bridge is no floor, and the near edge is closed to feet.
      this.physics.addMover(id, { shape: 'box', x: b.x, y: b.y - 0.25, z: b.z, hx: b.w / 2, hy: 0.25, hz: b.d! / 2, yaw: 0 }); this.physics.setMover(id, b.y - 0.25, false);
      this.physics.addMover(`edge:${b.id}`, { shape: 'box', x: b.x, y: b.y + 1, z: b.z + b.d! / 2 - 0.5, hx: b.w / 2 + 0.6, hy: 2, hz: 0.25, yaw: 0, rail: true });
    }
    this.progress = new Progress(this);
    const c = this.progress.checkpoint;
    this.hero = this.addActor({
      id: 0, faction: 'player', kind: 'ade', name: 'Ade', pos: this.ground(c.x, c.z), yaw: c.yaw,
      radius: PLAYER.radius, height: PLAYER.height, maxHp: PLAYER.maxHp, maxPosture: 1,
    });
    for (const s of level.spawns) this.spawn(s);
    for (const a of level.loadout ?? []) this.player.give(a); this.player.swap = 0;
    this.player.safe = { ...this.hero.pos, yaw: c.yaw };
  }

  private ground(x: number, z: number): Vec3 {
    const y = this.physics.groundBelow({ x, y: terrainHeight(x, z) + 6, z }, 20) ?? terrainHeight(x, z);
    return { x, y: y + 0.03, z };
  }

  groundY(x: number, z: number) { return terrainHeight(x, z); }
  sealY(a: LevelDef['arenas'][number], i: number) { return terrainHeight(a.seals[i].x, a.seals[i].z) + 2.5; }
  /** The enemy of that spawn, standing or fallen. */
  foe(id: string) { return this.actors.find((a) => a.brain?.spawn.id === id); }
  /** Adding an ally later (Amara) means calling this with faction 'ally' and giving it its own update. */
  addActor(o: Pick<Actor, 'faction' | 'kind' | 'name' | 'pos' | 'yaw' | 'radius' | 'height' | 'maxHp' | 'maxPosture' | 'id'> & Partial<Actor>): Actor {
    const a: Actor = {
      vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, grounded: true, hp: o.maxHp, posture: 0, sinceHurt: 99, collider: -1,
      state: { name: 'move', t: 0, dur: Infinity }, hitIds: new Set(), prev: { ...o.pos }, prevYaw: o.yaw,
      ...o, id: this.nextId++,
    };
    this.actors.push(a);
    this.physics.addActor(a);
    return a;
  }

  removeEnemy(e: Actor) { this.releaseToken(e); this.physics.removeActor(e); this.actors.splice(this.actors.indexOf(e), 1); if (this.player.lockId === e.id) this.player.lockId = null; if (this.player.aimId === e.id) this.player.aimId = null; }
  spawn(s: Spawn) {
    const d = ENEMIES[s.kind];
    const e = this.addActor({ id: 0, faction: 'enemy', kind: d.kind, name: s.name ?? d.name, pos: this.ground(s.x, s.z), yaw: s.yaw, radius: d.radius * (s.size ?? 1), height: d.height * (s.size ?? 1), maxHp: s.hp ?? d.hp, maxPosture: d.posture });
    e.brain = createBrain(s.leash ? { ...d, leash: s.leash } : d, s);
    if (s.behaviour === 'kneel') setState(e, 'dormant');
    return e;
  }

  actor(id: number) { return this.actors.find((a) => a.id === id); }
  emit(e: SimEvent) { this.events.push(e); }
  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
  get frozen() { return this.clock.frozen; }
  get timeScale() { return this.clock.scale; }

  /** Advances by real time. Returns the interpolation factor between the last two steps. */
  advance(dt: number, input: InputFrame): number {
    this.acc += this.clock.real(Math.min(dt, SIM.maxStepsPerFrame * SIM.step));
    let first = true;
    while (this.acc >= SIM.step) {
      this.acc -= SIM.step;
      this.step(first ? input : { ...input, pressed: {} });
      first = false;
    }
    if (first) for (const k of Object.keys(input.pressed) as (keyof typeof input.pressed)[]) if (input.pressed[k]) this.player.press(k);
    return this.acc / SIM.step;
  }

  step(input: InputFrame) {
    const dt = SIM.step;
    for (const a of this.actors) { a.prev.x = a.pos.x; a.prev.y = a.pos.y; a.prev.z = a.pos.z; a.prevYaw = a.yaw; }
    if (!this.clock.step(dt)) {
      for (const k of Object.keys(input.pressed) as (keyof typeof input.pressed)[]) if (input.pressed[k]) this.player.press(k);
      return;
    }
    this.time += dt; this.lookYaw = input.lookYaw;
    if (this.cutscene) {
      const c = this.cutscene; c.t += dt; this.playScene(c);
      const press = c.t > 0.6 && !!(input.pressed.interact || input.pressed.light || input.pressed.dodge), skip = press && (c.dur < 12 || (c.asked > 0 && c.t - c.asked < 4)); if (press) c.asked = c.t;
      if (c.t >= c.dur || skip) { this.cutscene = null; this.cast = [...c.lent]; this.leaveScene(c.def); this.emit({ type: 'cutscene', id: c.def.id, on: false, skipped: c.t < c.dur }); c.done(); }
      input = { ...emptyInput(), lookYaw: input.lookYaw, moveX: Math.sin(this.hero.yaw) * c.walk, moveZ: Math.cos(this.hero.yaw) * c.walk, sprint: c.run };
      this.player.invuln = 0.4;
      this.player.clearBuffer();
    }

    if (this.hero.state.name === 'dead') { this.hero.state.t += dt; this.deadT += dt; this.hero.vx = this.hero.vz = 0; }
    else updatePlayer(this, input, dt);
    this.shareTokens(dt);
    if (this.cutscene) for (const a of this.actors) if (a.brain && a.state.name === 'move' && !this.cutscene.lent.has(a)) a.vx = a.vz = 0; // nobody wanders off while the camera is on them
    for (const a of this.actors) if (a.brain && !(this.cutscene && a.state.name === 'move') && !this.asleep(a)) updateEnemy(this, a, dt * this.clock.world);
    this.throwing(dt);
    this.moveActors(dt);
    resolveAttacks(this, dt); this.archery.update(dt * this.clock.world);
    this.abilities.update(dt);
    this.inCombat = this.actors.some((a) => engaged(a) && alive(a) && dist2D(a.pos, this.hero.pos) < 18);
    this.progress.update(dt);
    this.afterStep?.(dt);
  }

  /** Far off and unaware: nothing it does can be seen or heard from here. */
  asleep(a: Actor) { return !engaged(a) && !this.cutscene && (a.state.name === 'move' || a.state.name === 'dormant' || (a.state.name === 'dead' && a.state.t > 12)) && dist2D(a.pos, this.hero.pos) > SLEEP; }

  private stones: { at: Vec3; t: number }[] = [];
  /** A stone off the road, thrown where he is looking. Whoever hears it land goes to see. */
  throwStone() {
    const h = this.hero, from = { x: h.pos.x, y: h.pos.y + 1.5, z: h.pos.z }, dir = { x: Math.sin(this.lookYaw), y: 0, z: Math.cos(this.lookYaw) }, stop = this.physics.cast(from, dir, STONE.range), d = stop === null ? STONE.range : Math.max(0.5, stop - 0.3), x = h.pos.x + dir.x * d, z = h.pos.z + dir.z * d;
    const at = { x, y: this.physics.groundBelow({ x, y: h.pos.y + 3, z }, 12) ?? h.pos.y, z }, time = 0.25 + d / STONE.speed; this.stones.push({ at, t: time }); this.emit({ type: 'stone', from, at, time });
  }
  private throwing(dt: number) { for (const q of this.stones) if ((q.t -= dt) <= 0) { hear(this, q.at, STONE.heard); this.emit({ type: 'stoneLand', at: q.at }); } if (this.stones.length) this.stones = this.stones.filter((q) => q.t > 0); }

  /** Which way is down, while Ade stands on a slope too steep to hold him. */
  private slope: { x: number; z: number } | null = null;
  private stuck = 0;
  private moveActors(step: number) {
    const fixed = (a: Actor) => a.state.name === 'traverse' || a.state.name === 'dead';
    for (const a of this.actors) {
      if (fixed(a) || (a.brain && this.asleep(a))) continue;
      const dt = a.brain ? step * this.clock.world : step;
      const decay = Math.exp(-8 * dt);
      a.kx *= decay; a.kz *= decay;
      let dx = (a.vx + a.kx) * dt, dz = (a.vz + a.kz) * dt;
      for (const o of this.actors) {
        if (o === a || fixed(o) || Math.abs(o.pos.y - a.pos.y) > 2) continue;
        const gap = a.radius + o.radius + 0.06, ox = a.pos.x - o.pos.x, oz = a.pos.z - o.pos.z, d = Math.hypot(ox, oz);
        if (d >= gap) continue;
        const share = o.radius / (a.radius + o.radius), n = d || 0.01;
        dx += ((ox || 0.01) / n) * (gap - d) * share * 0.5; dz += (oz / n) * (gap - d) * share * 0.5;
      }
      const resting = a.grounded && Math.abs(dx) + Math.abs(dz) < 1e-5;
      if (resting && a.brain) continue;
      a.vy = a.grounded && a.vy <= 0 ? -0.3 : Math.max(-SIM.maxFall, a.vy - SIM.gravity * dt);
      if (a !== this.hero) { this.physics.move(a, dx, a.vy * dt, dz); continue; }
      const T = PLAYER.traverse, down = this.slope, x = a.pos.x, z = a.pos.z, flying = !a.grounded;
      if (down) { const up = Math.min(0, dx * down.x + dz * down.z); dx += down.x * (T.slide * dt - up); dz += down.z * (T.slide * dt - up); }
      this.physics.move(a, dx, a.vy * dt, dz);
      // What a wall takes from a jump is gone. Ade falls in front of it instead of running on in the air.
      if (flying && !down && dt > 0) { const mx = (a.pos.x - x) / dt, mz = (a.pos.z - z) / dt; if (Math.hypot(mx, mz) < Math.hypot(dx, dz) / dt - 0.3) { a.vx = mx; a.vz = mz; } }
      // Walking square into a wall stops the legs too, instead of running on the spot.
      const asked = Math.hypot(dx, dz), got = Math.hypot(a.pos.x - x, a.pos.z - z); this.stuck = !flying && asked > 0.002 && got < asked * 0.25 ? this.stuck + 1 : 0;
      if (this.stuck > 3 && a.state.name === 'move') { a.vx = (a.pos.x - x) / dt; a.vz = (a.pos.z - z) / dt; }
      // Ground too steep to stand on is no foothold: he slips back down and cannot jump his way up it.
      const n = a.grounded ? this.physics.tilt(a.pos) : null, flat = n ? Math.hypot(n.x, n.z) : 0;
      this.slope = n && n.y > 0 && n.y < T.steep ? { x: n.x / flat, z: n.z / flat } : null; if (this.slope) { a.grounded = false; if (a.vy < -6) a.vy = -6; }
    }
    const h = this.hero, safe = this.player.safe;
    if (h.pos.y < safe.y - PLAYER.fall.depth && h.state.name !== 'dead') {
      h.pos = { x: safe.x, y: safe.y + 0.05, z: safe.z }; h.yaw = safe.yaw; h.prev = { ...h.pos };
      h.vx = h.vz = h.vy = h.kx = h.kz = 0;
      h.hp = Math.max(1, h.hp - PLAYER.fall.damage); this.player.crouching = false; this.player.invuln = 2;
      this.physics.place(h);
      setState(h, 'knockdown', PLAYER.hurt.knockdown, { t: 0.5 });
      this.emit({ type: 'fell' });
    }
  }

  // ---- Encounters -------------------------------------------------------------------------------------
  /** Hands out the right to attack. Everyone else keeps their distance, so a crowd is still a readable fight. */
  private shareTokens(dt: number) {
    this.tokenCooldown -= dt; this.sinceAttack += dt;
    const h = this.hero, foes = this.actors.filter((a) => engaged(a) && alive(a)).sort((a, b) => dist2D(a.pos, h.pos) - dist2D(b.pos, h.pos));
    foes.forEach((a, i) => { a.brain!.rank = i; });
    // Drinking in front of them is a mistake they make him pay for.
    if (h.state.name === 'heal' && !h.state.fired) for (const a of foes) a.brain!.cooldown -= dt * 1.5;
    let held = 0, next: Actor | null = null, best = Infinity;
    for (const a of foes) {
      const b = a.brain!;
      if (b.hasToken) { held++; b.waited = 0; continue; } b.waited += dt;
      if (b.cooldown > 0 || a.state.name !== 'move' || b.mode === 'guarding' || b.unseen > 0.6) continue;
      // Those Ade can see go first, and nobody attacks through a comrade.
      const yaw = yawTo(h.pos, a.pos), d = dist2D(a.pos, h.pos) + (Math.abs(wrap(yaw - this.lookYaw)) > 1 ? GROUP.unseen : 0) - b.waited * GROUP.waited;
      if (foes.some((o) => o !== a && dist2D(o.pos, h.pos) < dist2D(a.pos, h.pos) && Math.abs(wrap(yawTo(h.pos, o.pos) - yaw)) < 0.3 && o.state.name !== 'broken')) continue;
      if (d < best) { best = d; next = a; }
    }
    if (next && held < GROUP.tokens[Math.min(foes.length, GROUP.tokens.length - 1)] && this.tokenCooldown <= 0 && h.state.name !== 'execute') { next.brain!.hasToken = true; this.tokenCooldown = GROUP.stagger; }
  }
  /** Two attackers never start together. */
  attackBegan() { this.sinceAttack = 0; }
  /** Has the last attack been readable for long enough that another may start? */
  get mayAttack() { return this.sinceAttack >= GROUP.stagger; }
  /** A captain and his guards take turns: no one may start while a blow that could land with theirs is still coming. */
  crossing(e: Actor) { return this.actors.some((o) => o !== e && o.brain && (o.brain.def.phases || e.brain!.def.phases) && o.state.name === 'attack' && (o.state.attack!.chain || o.state.t < o.state.attack!.windup + o.state.attack!.active + 0.2)); }
  private sinceAttack = 9;
  releaseToken(a: Actor) {
    if (!a.brain?.hasToken) return;
    a.brain.hasToken = false; a.brain.nextAttack = null;
    this.tokenCooldown = Math.max(this.tokenCooldown, GROUP.rest);
  }

  alert(e: Actor, spread: boolean) {
    const b = e.brain!;
    if (engaged(e)) return;
    setMode(e, 'pursuit'); b.awareness = 1; b.unseen = 0; b.seen = { ...this.hero.pos }; b.cooldown = Math.min(b.cooldown, 0.5);
    if (e.state.name === 'dormant') setState(e, 'rise', 1.15);
    if (spread) for (const o of this.actors) if (o !== e && o.brain && alive(o) && !o.brain.def.phases && !(o.state.name === 'dormant' && !this.stirs(o)) && dist2D(o.pos, e.pos) < ENEMY_AI.callForHelpRadius) this.alert(o, false);
  }
  /** May a kneeling one get up yet? */
  stirs(e: Actor) { if (this.cutscene) return false; const w = e.brain!.spawn.waits; return !w || this.progress.quest.holds(w); }
  wake(e: Actor) {
    if (e.state.name !== 'dormant') return;
    setState(e, 'rise', e.brain!.def.phases ? 1.7 : 1.15);
    this.emit({ type: 'alerted', actor: e.id });
    this.alert(e, true);
  }

  looseArrow(p: Actor, charge: number) { this.archery.loose(p, this.aimPoint, charge); }
  give(arm: Arm) { this.player.give(arm); this.emit({ type: 'armed', arm }); }
  /** Seconds in which nobody starts a new attack, so that one mistake is never followed by a blow he could not have met. */
  mercy(t: number) { this.tokenCooldown = Math.max(this.tokenCooldown, t); this.sinceAttack = Math.min(this.sinceAttack, GROUP.stagger - t); for (const a of this.actors) if (a.brain?.hasToken && a.state.name === 'move') { a.brain.hasToken = false; a.brain.nextAttack = null; } }

  /** An ordinary guard who has noticed nothing, with Ade close behind. */
  takedownTarget(): Actor | null {
    const h = this.hero; if (!['move', 'aim'].includes(h.state.name) || !h.grounded) return null;
    return this.actors.find((e) => e.brain && e.state.name === 'move' && !e.brain.def.phases && !e.brain.def.armored && !engaged(e) && e.brain.mode !== 'alerted' && dist2D(e.pos, h.pos) < TAKEDOWN.range && Math.abs(e.pos.y - h.pos.y) < TAKEDOWN.height
      && Math.abs(wrap(yawTo(e.pos, h.pos) - e.yaw)) > TAKEDOWN.behind && Math.abs(wrap(yawTo(h.pos, e.pos) - h.yaw)) < 1.3 && this.physics.lineOfSight({ x: h.pos.x, y: h.pos.y + 1.1, z: h.pos.z }, { x: e.pos.x, y: e.pos.y + 1.1, z: e.pos.z })) ?? null;
  }
  takedownImpact(p: Actor, t: Actor) {
    t.hp = 0; this.clock.freeze(0.07); this.emit({ type: 'takedownImpact', attacker: p.id, target: t.id, at: { x: t.pos.x, y: t.pos.y + t.height * 0.72, z: t.pos.z }, blade: ARSENAL[this.player.weapon].blade });
  }

  executable(): Actor | null { return this.actors.find((e) => e.faction === 'enemy' && canExecute(this.hero, e)) ?? null; }

  executeImpact(p: Actor, t: Actor) {
    const D = t.brain!.def.executeDamage, spared = !!D && (t.hp > D || floorOf(t) > 0), final = isElite(t) && t.brain!.phase >= t.brain!.def.phases!.length && !spared; if (spared) wound(t, D!); else t.hp = 0;
    this.clock.freeze(TIME.hold.execute); this.clock.play(final ? 'finalBlow' : 'execute');
    p.hp = Math.min(p.maxHp, p.hp + PLAYER.execution.healAmount);
    this.player.stamina = this.player.maxStamina; this.player.exhausted = false;
    this.emit({ type: 'executeImpact', attacker: p.id, target: t.id, at: { x: t.pos.x, y: t.pos.y + t.height * 0.55, z: t.pos.z }, final });
  }

  /** `variant` tells the picture how it fell: 0 where it stood, 1 finished on its knees, 2 thrown down by a heavy blow, 3 taken from behind. */
  killEnemy(e: Actor, by: Actor, executed = false, heavy = false) {
    const quiet = e.state.name === 'executed' && e.state.variant === 2; this.releaseToken(e);
    e.hp = 0;
    setState(e, 'dead', Infinity, { variant: quiet ? 3 : executed ? 1 : heavy ? 2 : 0 });
    if (heavy) e.yaw = yawTo(e.pos, by.pos);
    if (!executed) { push(e, by, heavy ? 3.4 : 2); this.clock.play('kill'); }
    this.emit({ type: 'death', actor: e.id, at: { ...e.pos } });
    if (e.brain!.spawn.id) this.fallen.add(e.brain!.spawn.id);
    if (this.progress.sealed?.boss === e.brain!.spawn.id) this.progress.seal(null);
    if (e.brain!.def.kind === 'guardian') this.emit({ type: 'say', lines: 'guardianDeath' });
  }

  beginPhase(e: Actor) {
    const b = e.brain!, next = b.def.phases![b.phase++];
    e.maxHp = next.hp; e.hp = 1; e.maxPosture = next.posture; e.posture = 0;
    b.cooldown = 0.3; b.hardened = 0;
    setState(e, 'phaseShift', 2.5);
    this.emit({ type: 'say', lines: 'guardianPhase' });
  }
  /** A change of mind in the middle of a fight: a shout nothing can interrupt, and then other blows. */
  beginStage(e: Actor) {
    const b = e.brain!, S = b.def.stages!; if (b.due) b.phase = S.findIndex((s) => s.rises); b.due = false; const next = S[b.phase++]; this.releaseToken(e); b.cooldown = 0.4; b.hardened = 0; b.nextAttack = null; if (next.rises) { e.posture = 0; setState(e, 'phaseShift', next.shout, { variant: RISING }); this.emit({ type: 'stage', actor: e.id, n: b.phase }); this.emit({ type: 'resurrect', actor: e.id, at: { ...e.pos }, part: 'falls' }); return; }
    e.posture *= 0.4;
    setState(e, 'phaseShift', next.shout); this.emit({ type: 'stage', actor: e.id, n: b.phase }); if (next.says) this.emit({ type: 'say', lines: next.says });
  }
  /** He goes to his knees, the Ash runs back into him, and he stands. Nothing in it can hurt Ade, and nothing can hurt him. */
  resurrect(e: Actor, dt: number) {
    const s = e.state, b = e.brain!, R = RESURRECTION, at = (t: number) => s.t >= t && s.t - dt < t, part = (p: 'fills' | 'stands' | 'bursts') => this.emit({ type: 'resurrect', actor: e.id, at: { ...e.pos }, part: p });
    if (at(R.speaks)) this.emit({ type: 'say', lines: b.def.stages![b.phase - 1].says! }); if (at(R.fill[0])) part('fills'); if (at(R.stands)) part('stands');
    e.hp = Math.max(e.hp, e.maxHp * (R.at + (R.to - R.at) * clamp((s.t - R.fill[0]) / (R.fill[1] - R.fill[0]), 0, 1))); e.posture = e.maxPosture * R.posture; b.stunHits = b.guardStreak = 0;
    if (s.t > R.stands) e.yaw = turnTo(e.yaw, yawTo(e.pos, this.hero.pos), 3 * dt);
    if (at(R.burst)) { part('bursts'); if (dist2D(e.pos, this.hero.pos) < 6) push(this.hero, e, 4.5); }
    if (s.t >= s.dur) { b.cooldown = R.grace; b.hardened = 1; setState(e, 'move'); }
  }
  phaseBurst(e: Actor) {
    if (e.brain!.def.stages && !e.brain!.def.stages[e.brain!.phase - 1].burst) return;
    if (dist2D(e.pos, this.hero.pos) < 6) push(this.hero, e, 5);
    this.emit({ type: 'phase', actor: e.id, at: { ...e.pos } });
  }

  startCutscene(def: Cutscene, done: () => void) {
    this.clock.reset();
    this.cutscene = { def, t: 0, dur: def.shots.reduce((n, s) => n + s.duration, 0), done, asked: 0, act: 0, cue: 0, walk: 0, run: false, lent: new Set() };
    this.emit({ type: 'cutscene', id: def.id, on: true });
  }

  private cast: Actor[] = [];
  /** Moves Ade to a mark of a cutscene, on whatever floor is there. */
  private mark(x: number, z: number, yaw: number, floor?: number) {
    const h = this.hero, t = floor ?? terrainHeight(x, z), y = this.physics.groundBelow({ x, y: floor !== undefined ? floor : Math.max(t, Math.abs(h.pos.x - x) + Math.abs(h.pos.z - z) < 4 ? h.pos.y : t) + 1.2, z }, 4) ?? t;
    h.pos = { x, y: y + 0.03, z }; h.prev = { ...h.pos }; h.yaw = h.prevYaw = yaw; h.vx = h.vz = h.vy = 0; h.grounded = true; this.physics.place(h); this.player.safe = { ...h.pos, yaw };
  }
  private playScene(c: NonNullable<Simulation['cutscene']>) {
    const { acts = [], cues = [] } = c.def;
    for (; c.act < acts.length && c.t >= acts[c.act].at; c.act++) {
      const a = acts[c.act]; if (a.who) { this.direct(c, a); continue; } if (a.x !== undefined) this.mark(a.x, a.z!, a.yaw ?? this.hero.yaw, a.y); else if (a.yaw !== undefined) this.hero.yaw = this.hero.prevYaw = a.yaw;
      c.walk = a.walk ?? 0; c.run = !!a.run; if (a.clip) setState(this.hero, 'scene', Infinity, { scene: a.clip, rate: a.rate ?? 1 }); else setState(this.hero, 'move');
    }
    for (; c.cue < cues.length && c.t >= cues[c.cue].at; c.cue++) this.progress.act(cues[c.cue]);
  }
  /** One of the soldiers takes his part in a cutscene. */
  private direct(c: NonNullable<Simulation['cutscene']>, a: SceneAct) {
    const e = this.actors.find((x) => x.brain?.spawn.id === a.who); if (!e) return; const b = e.brain!;
    if (a.spent || a.falls) { if (a.x !== undefined) { e.pos = this.ground(a.x, a.z!); e.prev = { ...e.pos }; } if (a.yaw !== undefined) e.yaw = e.prevYaw = a.yaw; e.vx = e.vz = e.kx = e.kz = 0; b.ember = a.ember; if (a.falls) setState(e, 'dead', Infinity, { variant: 1 }); else if (e.state.name !== 'broken') setState(e, 'broken', Infinity); return; }
    if (!alive(e)) return; if (a.rise) return this.wake(e); if (a.home) { c.lent.delete(e); return this.sendHome(e); }
    c.lent.add(e); if (a.x !== undefined) this.stand(e, a.x, a.z!); if (a.yaw !== undefined) e.yaw = a.yaw; if (a.x !== undefined) e.prevYaw = e.yaw;
    const v = a.walk ?? 0; e.vx = Math.sin(e.yaw) * v; e.vz = Math.cos(e.yaw) * v; setState(e, a.kneel ? 'dormant' : 'move'); b.mode = a.armed ? 'alerted' : 'idle'; b.ember = a.ember;
  }
  private stand(e: Actor, x: number, z: number) { e.pos = this.ground(x, z); e.prev = { ...e.pos }; e.vx = e.vz = e.vy = e.kx = e.kz = 0; e.grounded = true; this.physics.place(e); }
  private sendHome(e: Actor) { const s = e.brain!.spawn; this.stand(e, s.x, s.z); e.yaw = e.prevYaw = s.yaw; e.brain = createBrain(e.brain!.def, s); setState(e, s.behaviour === 'kneel' ? 'dormant' : 'move'); }
  private leaveScene(def: Cutscene) {
    for (const e of this.cast) this.sendHome(e); this.cast = [];
    for (const a of def.acts ?? []) if (a.falls) { const e = this.foe(a.who!); if (e && e.state.name !== 'dead') setState(e, 'dead', Infinity, { variant: 1 }); }
    if (this.hero.state.name === 'scene') setState(this.hero, 'move');
    const l = def.leave; if (l && dist2D(l, this.hero.pos) > 0.6) this.mark(l.x, l.z, l.yaw);
  }

  // ---- Death and return -------------------------------------------------------------------------------
  killPlayer() {
    this.deadT = 0; this.player.lockId = this.player.aimId = null;
    setState(this.hero, 'dead');
    this.clock.reset(); this.clock.play('death'); this.abilities.reset();
    this.emit({ type: 'playerDeath' });
  }
  get canRespawn() { return this.hero.state.name === 'dead' && this.deadT > 1.6; }

  /** Fallen enemies stay fallen. Living ones return to their posts, healed. */
  respawn() {
    const c = this.progress.checkpoint, h = this.hero;
    h.pos = this.ground(c.x, c.z); h.prev = { ...h.pos }; h.yaw = h.prevYaw = c.yaw;
    h.vx = h.vz = h.vy = h.kx = h.kz = 0; h.hp = h.maxHp;
    setState(h, 'move');
    this.physics.place(h);
    this.player = new PlayerControl().inherit(this.player); this.archery.clear();
    this.clock.reset(); this.abilities.reset();
    this.player.safe = { ...h.pos, yaw: h.yaw };
    for (const e of [...this.actors]) {
      if (!e.brain) continue; const s = e.brain.spawn;
      // Those who fight beside a captain come back with him.
      if (!alive(e)) { if (!s.beside || this.fallen.has(s.beside)) continue; this.fallen.delete(s.id); }
      this.physics.removeActor(e);
      this.actors.splice(this.actors.indexOf(e), 1);
      this.spawn(e.brain.spawn);
    }
    this.progress.onRespawn();
    this.emit({ type: 'respawn' });
  }

  dispose() { this.physics.dispose(); }
}
