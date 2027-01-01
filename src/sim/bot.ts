import { ARMS } from '../config/arsenal';
import { centreX, elevation } from '../level/terrain';
import type { Vec3 } from '../level/types';
import { alive } from './combat';
import { engaged } from './enemy';
import { dist2D, wrap, yawTo } from './math';
import type { Simulation } from './simulation';
import { emptyInput, type Actor, type InputFrame } from './types';

/**
 * Plays the chapter through the same InputFrame a person uses, and finds its way by the same objectives and marks the player is shown:
 * if it can finish, every objective points somewhere that can be reached and done. `skill` is the chance that it reacts to an attack at all.
 */
export class Bot {
  /** Waits where it is between fights instead of following the story. */
  stay = false;
  /** Creeps up on those who have not seen it. Otherwise it walks straight in. */
  quiet = true;
  private reacted = -1;
  private tick = 0;
  private stuck = 0; private nudge = 0; private veer = 0.4;
  private way: Vec3[] | null = null; private hop: Vec3 | null = null; private wayFor = ''; private wayT = 0;
  private skip = new Map<string, number>();
  constructor(private sim: Simulation, private skill = 1, private random: () => number = Math.random) {}

  next(): InputFrame {
    const { sim } = this, i = emptyInput(), h = sim.hero;
    this.tick++;
    if (sim.cutscene) return i;
    if (h.state.name === 'dead') { if (sim.canRespawn) { sim.respawn(); this.way = null; } return i; }
    const foes = sim.actors.filter((a) => a.brain && alive(a) && engaged(a) && dist2D(a.pos, h.pos) < 16 && Math.abs(a.pos.y - h.pos.y) < 2.5);
    if (foes.length) return this.fight(i, foes.sort((a, b) => dist2D(a.pos, h.pos) - dist2D(b.pos, h.pos)));
    return this.stay ? i : this.travel(i);
  }

  private go(i: InputFrame, yaw: number, mag = 1) { i.moveX = Math.sin(yaw) * mag; i.moveZ = Math.cos(yaw) * mag; i.lookYaw = yaw; }

  /** One step of the way to a place, near or far. False when there is no way that it can see. */
  private walk(i: InputFrame, to: Vec3, mag = 1): boolean {
    const { sim } = this, h = sim.hero, far = Math.abs(to.z - h.pos.z) > 11, key = `${Math.round(to.x)},${Math.round(to.z)}`;
    if (!this.way || this.wayFor !== key || this.tick - this.wayT > 45) {
      this.wayFor = key; this.wayT = this.tick; this.way = null;
      // A hop along the road is kept until it is reached. Chosen afresh each time, two that look equally good would have it walk to and fro.
      const kept = far && this.hop && Math.sign(this.hop.z - h.pos.z) === Math.sign(to.z - h.pos.z) && dist2D(this.hop, h.pos) > 1.2 && dist2D(this.hop, h.pos) < 14 ? sim.nav.path(h.pos, this.hop, 0.36) : null; if (kept) { this.way = kept.length ? kept : [this.hop!]; } else {
      const tries: Vec3[] = far ? [8, 6, 4, 10].flatMap((d) => { const z = h.pos.z + Math.sign(to.z - h.pos.z) * d, c = centreX(z); return [c, c - 3, c + 3, c - 6, c + 6, c - 10, c + 10].map((x) => ({ x, y: h.pos.y, z })); }) : [to, { ...to, x: to.x + 0.9 }, { ...to, x: to.x - 0.9 }, { ...to, z: to.z + 0.9 }];
      for (const t of tries) { const y = sim.physics.groundBelow({ x: t.x, y: (far ? h.pos.y : Math.max(h.pos.y, to.y)) + 1.5, z: t.z }, 5); if (y === null || (far && Math.abs(y - elevation(t.z)) > 1.75)) continue; const at = { x: t.x, y, z: t.z }, p = sim.nav.path(h.pos, at, 0.36, far ? undefined : 5000); if (p) { this.way = p.length ? p : [at]; this.hop = far ? at : null; break; } } }
    }
    const next = this.way?.[0]; if (!next) return false;
    if (dist2D(next, h.pos) < 0.28) { this.way!.shift(); if (!this.way!.length) this.way = null; }
    this.stuck = Math.hypot(h.pos.x - h.prev.x, h.pos.z - h.prev.z) < 0.004 ? this.stuck + 1 : 0; if (this.stuck > 40) { this.nudge = 40; this.stuck = 0; this.veer = ((this.veer * 1.7 + 1.3) % 4.6) - 2.3; } this.nudge--;
    this.go(i, yawTo(h.pos, next) + (this.nudge > 0 ? Math.PI + this.veer : 0), mag); return true;
  }
  private crouch(i: InputFrame, on: boolean) { if (on !== this.sim.player.crouching && this.tick % 30 === 0) i.pressed.crouch = true; }

  private travel(i: InputFrame): InputFrame {
    const { sim } = this, h = sim.hero, pc = sim.player, q = sim.progress.quest, o = q.current;
    if (!o || !['move', 'aim', 'block'].includes(h.state.name)) return i;
    if (h.hp < h.maxHp * 0.5 && pc.heals > 0 && h.state.name === 'move') { i.pressed.heal = true; return i; }
    if (sim.takedownTarget()) { i.pressed.interact = true; return i; }
    const m = o.at, to = q.mark(); if (!to) return i;
    if (m && 'targets' in m && !q.refill) return this.shoot(i, to);
    const spare = sim.level.interactables.find((s) => s.kind === 'supply' && !sim.progress.taken.has(s.id) && (this.skip.get(s.id) ?? 0) < 600 && (!s.when || q.holds(s.when)) && dist2D(s, h.pos) < 9 && s.y === undefined);
    const item = spare ?? (q.refill ? sim.level.interactables.find((x) => x.id === q.refill) : undefined) ?? (m && 'item' in m ? sim.level.interactables.find((x) => x.id === m.item) : undefined);
    if (item) {
      const at = sim.progress.placeOf(item); if (spare) this.skip.set(item.id, (this.skip.get(item.id) ?? 0) + 1); this.crouch(i, false);
      if (dist2D(at, h.pos) < item.radius * 0.85 && Math.abs((at.y ?? h.pos.y) - h.pos.y) < 1.6) { if (this.tick % 12 === 0) i.pressed.interact = true; return i; }
      if (!this.walk(i, { x: at.x, y: at.y ?? h.pos.y, z: at.z }) && spare) this.skip.set(item.id, 1e9); return i;
    }
    const prey = sim.actors.find((a) => a.brain && alive(a) && a.state.name === 'move' && dist2D(a.pos, h.pos) < 12), creep = this.quiet && !!prey && !prey.brain!.def.phases; this.crouch(i, creep);
    i.sprint = !creep && dist2D(to, h.pos) > 3; this.walk(i, to); return i;
  }

  private shoot(i: InputFrame, t: Vec3): InputFrame {
    const { sim } = this, h = sim.hero, pc = sim.player, at = { ...t, y: t.y - 0.5 }, from = sim.archery.muzzle(h), d = dist2D(h.pos, at); this.crouch(i, false);
    if (d > 20 || !sim.physics.lineOfSight(from, at)) { i.sprint = true; if (!this.walk(i, { x: at.x, y: h.pos.y, z: at.z + 14 })) this.walk(i, { x: at.x, y: h.pos.y, z: at.z + 9 }); return i; }
    if (pc.weapon !== 'bow') { i.pressed.arm2 = true; return i; }
    i.blockHeld = true; i.aim = at; i.lookYaw = yawTo(h.pos, at); if (h.state.name === 'aim' && h.state.charge! >= 1 && !h.state.fired && Math.abs(wrap(i.lookYaw - h.yaw)) < 0.05) i.pressed.light = true; return i;
  }

  private fight(i: InputFrame, foes: Actor[]): InputFrame {
    const { sim } = this, h = sim.hero, f = foes[0], d = dist2D(h.pos, f.pos), to = yawTo(h.pos, f.pos);
    i.lookYaw = to; this.crouch(i, false);
    const best = sim.player.owned.has('oathkeeper') ? 4 : sim.player.owned.has('ashboundBlade') ? 3 : 1; if (sim.player.weapon !== ARMS[best - 1] && h.state.name !== 'attack' && this.tick % 10 === 0) { i.pressed[`arm${best}` as 'arm1'] = true; return i; }
    if (sim.player.lockId === null && this.tick % 20 === 0) i.pressed.lock = true;
    if (sim.executable()) { i.pressed.interact = true; return i; }
    // The gold goes out whenever it is ready and there is someone worth it in front.
    if (d < 4 && sim.abilities.unlocked.has('ancestralWrath') && sim.player.owned.has('oathkeeper') && !sim.abilities.waiting('ancestralWrath') && f.maxHp >= 150 && ['move', 'block'].includes(h.state.name) && this.tick % 15 === 0) { i.pressed.ability = true; return i; }
    const threat = foes.find((e) => e.state.name === 'attack' && e.state.attack && e.state.t < e.state.attack.windup + 0.05 && dist2D(e.pos, h.pos) < e.state.attack.range + e.state.attack.lunge + 1);
    if (threat) {
      const atk = threat.state.attack!, left = atk.windup - threat.state.t;
      const key = threat.id * 1e6 + Math.round((sim.time - threat.state.t) * 30);
      if (left < 0.1 && this.reacted !== key) {
        this.reacted = key;
        if (this.random() < this.skill) {
          if (atk.blockable) { i.pressed.block = true; i.blockHeld = true; }
          else { i.pressed.dodge = true; this.go(i, yawTo(h.pos, threat.pos) + 1.9); }
        }
      }
      return i;
    }
    if (h.hp < h.maxHp * 0.45 && sim.player.heals > 0 && d > 3) { i.pressed.heal = true; return i; }
    if (d > (sim.player.weapon === 'fists' ? 1.1 : 2.0) + f.radius * 0.6) { if (d > 3 && !sim.physics.clearWalk(h.pos, f.pos, 0.34)) this.walk(i, f.pos); else this.go(i, to); i.sprint = d > 4; }
    else if (this.tick % 9 === 0 && sim.player.stamina > 28) i.pressed[(sim.player.combo >= 2 && f.brain!.def.armored) || f.brain!.mode === 'guarding' ? 'heavy' : 'light'] = true;
    return i;
  }
}
