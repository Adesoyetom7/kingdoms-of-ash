import { BOW } from '../config/arsenal';
import { ATTACKS } from '../config/attacks';
import type { Vec3 } from '../level/types';
import { segmentToCapsule } from './bladeSweep';
import { alive, strike } from './combat';
import { engaged, hear } from './enemy';
import { dist2D } from './math';
import type { Simulation } from './simulation';
import type { Actor } from './types';

export interface Arrow {
  id: number; pos: Vec3; prev: Vec3; vel: Vec3; power: number; t: number;
  /** Once it has struck: stone holds it where it is, a body carries it. `rel` is its place in that body's own frame. */
  stuck: boolean; body?: number; rel?: Vec3; taken?: boolean;
}
/** How near a straight flight passes to a point. */
function near(a: Vec3, b: Vec3, p: Vec3) { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, L = d.x * d.x + d.y * d.y + d.z * d.z || 1, k = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / L)); return Math.hypot(a.x + d.x * k - p.x, a.y + d.y * k - p.y, a.z + d.z * k - p.z); }
const length = (v: Vec3) => Math.hypot(v.x, v.y, v.z) || 1;

/** Arrows in the air and arrows that have landed. They are real things in the world: they fall, they stop at stone, and they can be taken back. */
export class Archery {
  arrows: Arrow[] = []; private next = 1;
  constructor(private sim: Simulation) {}

  /** Where an arrow leaves the bow. */
  muzzle(p: Actor): Vec3 { const [l, u, f] = BOW.from, s = Math.sin(p.yaw), c = Math.cos(p.yaw), low = this.sim.player.crouching ? 0.4 : 0; return { x: p.pos.x + c * l + s * f, y: p.pos.y + u - low, z: p.pos.z - s * l + c * f }; }

  loose(p: Actor, to: Vec3 | null, charge: number) {
    const at = this.muzzle(p), power = BOW.weak + (1 - BOW.weak) * ((charge - BOW.least) / (1 - BOW.least)), v = BOW.speed * (0.6 + 0.4 * power);
    const d = to ? { x: to.x - at.x, y: to.y - at.y, z: to.z - at.z } : { x: Math.sin(p.yaw), y: 0, z: Math.cos(p.yaw) }, n = length(d);
    // Aimed a hair high, so that it arrives under the reticle instead of falling short of it.
    const rise = 0.5 * BOW.gravity * (to ? n / v : 0);
    this.arrows.push({ id: this.next++, pos: at, prev: { ...at }, vel: { x: (d.x / n) * v, y: (d.y / n) * v + rise, z: (d.z / n) * v }, power, t: 0, stuck: false });
    this.sim.emit({ type: 'loose', actor: p.id, at });
  }

  update(dt: number) {
    const { sim } = this, h = sim.hero;
    for (const a of this.arrows) {
      if (a.stuck) { this.collect(a, h); continue; }
      a.t += dt; a.prev = { ...a.pos }; a.vel.y -= BOW.gravity * dt;
      const to = { x: a.pos.x + a.vel.x * dt, y: a.pos.y + a.vel.y * dt, z: a.pos.z + a.vel.z * dt }, d = { x: to.x - a.pos.x, y: to.y - a.pos.y, z: to.z - a.pos.z }, n = length(d);
      const wall = sim.physics.cast(a.pos, { x: d.x / n, y: d.y / n, z: d.z / n }, n);
      const end = wall === null ? to : { x: a.pos.x + (d.x / n) * wall, y: a.pos.y + (d.y / n) * wall, z: a.pos.z + (d.z / n) * wall };
      let struck: { e: Actor; at: Vec3; far: number } | null = null;
      for (const e of sim.actors) {
        if (e === h || !e.brain || !alive(e) || e.state.name === 'executed') continue;
        const c = segmentToCapsule(a.pos, end, e), far = dist2D(c.at, a.pos); if (c.d < e.radius + 0.04 && (!struck || far < struck.far)) struck = { e, at: c.at, far };
      }
      const mark = sim.level.targets.find((t) => !sim.progress.shot.has(t.id) && (!t.when || sim.progress.quest.holds(t.when)) && near(a.pos, end, t) < t.r);
      if (mark && !struck) { sim.progress.shot.add(mark.id); a.taken = mark.look === 'rope'; a.pos = a.prev = { x: mark.x, y: mark.y, z: mark.z }; a.vel.x *= 0.05; a.vel.z *= 0.05; a.vel.y = 0; const c = sim.progress.quest.count; sim.emit({ type: 'targetHit', id: mark.id, at: { ...a.pos }, n: c?.n ?? 1, of: c?.of ?? 1 }); hear(sim, mark, 4); continue; }
      if (struck) { this.hit(a, struck.e, struck.at); continue; }
      a.pos = end;
      if (wall !== null) { a.stuck = true; sim.emit({ type: 'arrowStuck', at: { ...end } }); hear(sim, end, BOW.heard); } else if (a.t > BOW.life || end.y < -60) a.taken = true;
    }
    if (this.arrows.some((a) => a.taken)) this.arrows = this.arrows.filter((a) => !a.taken);
  }

  private hit(a: Arrow, e: Actor, at: Vec3) {
    // How high it passes the middle of him tells head from chest. Where it touches the round of his body does not.
    const { sim } = this, flat = a.vel.x ** 2 + a.vel.z ** 2 || 1, u = ((e.pos.x - a.pos.x) * a.vel.x + (e.pos.z - a.pos.z) * a.vel.z) / flat, up = a.pos.y + a.vel.y * u, head = (up - e.pos.y) / e.height > BOW.head, unaware = !engaged(e) && e.brain!.mode !== 'alerted', n = length(a.vel), s = Math.sin(e.yaw), c = Math.cos(e.yaw), dx = at.x - e.pos.x, dz = at.z - e.pos.z;
    a.stuck = true; a.body = e.id; a.pos = at; a.rel = { x: dx * c - dz * s, y: at.y - e.pos.y, z: dx * s + dz * c };
    strike(sim, sim.hero, e, head ? { ...ATTACKS.arrow, reaction: 'heavy' } : ATTACKS.arrow, { at, cut: { x: a.vel.x / n, y: a.vel.y / n, z: a.vel.z / n }, scale: a.power * (head ? BOW.headDamage : 1) * (unaware ? BOW.unaware : 1) });
  }

  /** Spent arrows go back in the quiver as he passes: those in stone, and those in the fallen. */
  private collect(a: Arrow, h: Actor) {
    const { sim } = this, body = a.body !== undefined ? sim.actor(a.body) : undefined; if (a.body !== undefined && !body) { a.taken = true; return; }
    if (body && alive(body)) return; const at = body ? body.pos : a.pos;
    if (sim.player.arrows >= BOW.most || dist2D(at, h.pos) > BOW.pickUp || Math.abs(at.y - h.pos.y) > 2.2) return;
    a.taken = true; sim.player.arrows++; sim.emit({ type: 'arrowTaken', n: 1 });
  }
  clear() { this.arrows = []; }
}
