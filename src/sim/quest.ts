import type { Cond, Mark, Objective } from '../level/types';
import { terrainHeight } from '../level/terrain';
import { alive } from './combat';
import { dist2D } from './math';
import type { Simulation } from './simulation';

/** What the story asks of the player, one thing at a time. The list is level data; this only keeps the place in it. */
export class Quest {
  index = -1;
  constructor(private sim: Simulation) {}
  get current(): Objective | null { return this.sim.level.objectives[this.index] ?? null; }

  update() {
    const list = this.sim.level.objectives; if (!list.length) return;
    if (this.index < 0) this.to(0);
    for (let guard = 0; guard < list.length; guard++) {
      const o = this.current; if (!o || !this.holds(o.done)) return;
      this.sim.emit({ type: 'objectiveDone', text: o.text }); for (const a of o.then ?? []) this.sim.progress.act(a);
      // Whatever has been done already is passed over without a word, but what follows from it still happens.
      let next = this.index + 1; while (next < list.length && this.holds(list[next].done)) { for (const a of list[next].then ?? []) this.sim.progress.act(a); next++; }
      this.to(next);
    }
  }
  /** Begins an objective. `quietly` when a saved game is picked up. */
  to(i: number, quietly = false) { this.index = i; const o = this.current; this.sim.emit({ type: 'objective', text: o?.text ?? '' }); if (o && !quietly) for (const a of o.begin ?? []) this.sim.progress.act(a); }

  holds(c: Cond): boolean {
    const { sim } = this, p = sim.progress;
    if ('slain' in c) return this.slain(c.slain) >= (c.n ?? c.slain.length);
    if ('shot' in c) return c.shot.filter((t) => p.shot.has(t)).length >= (c.n ?? c.shot.length);
    if ('taken' in c) return p.taken.has(c.taken);
    if ('fired' in c) return p.fired.has(c.fired);
    if ('open' in c) return p.opened.has(c.open);
    if ('seen' in c) return p.seenCutscenes.has(c.seen);
    if ('past' in c) return sim.hero.pos.z < c.past;
    if ('near' in c) return dist2D(sim.hero.pos, c.near) < c.near.r;
    if ('hurt' in c) { const e = sim.foe(c.hurt); return sim.fallen.has(c.hurt) || (!!e && (!alive(e) || e.hp / e.maxHp < c.below)); }
    if ('all' in c) return c.all.every((x) => this.holds(x));
    if ('any' in c) return c.any.some((x) => this.holds(x));
    return !this.holds(c.not);
  }
  private slain(ids: string[]) { return ids.filter((id) => this.sim.fallen.has(id)).length; }

  /** How many of how many, when the objective is a number of things. */
  get count(): { n: number; of: number } | null {
    const c = this.current?.done; if (!c) return null;
    if ('slain' in c && c.slain.length > 1) return { n: this.slain(c.slain), of: c.n ?? c.slain.length };
    if ('shot' in c && c.shot.length > 1) return { n: c.shot.filter((t) => this.sim.progress.shot.has(t)).length, of: c.n ?? c.shot.length };
    return null;
  }
  /** Out of arrows with something still to shoot: where more are to be had. */
  get refill(): string | null { const r = this.current?.refill; return r && this.sim.player.owned.has('bow') && this.sim.player.arrows <= 0 && !this.sim.archery.arrows.some((a) => !a.stuck) ? r : null; }
  /** Where the objective is now, or null when there is nowhere in particular. */
  mark(m: Mark | undefined = this.refill ? { item: this.refill } : this.current?.at): { x: number; y: number; z: number } | null {
    const { sim } = this, h = sim.hero.pos; if (!m) return null;
    const nearest = <T extends { x: number; z: number }>(l: T[]) => l.sort((a, b) => dist2D(a, h) - dist2D(b, h))[0] ?? null;
    if ('who' in m) { const e = nearest(sim.actors.filter((a) => a.brain && alive(a) && m.who.includes(a.brain.spawn.id)).map((a) => ({ x: a.pos.x, y: a.pos.y + a.height + 0.5, z: a.pos.z }))); return e; }
    if ('targets' in m) return nearest(sim.level.targets.filter((t) => m.targets.includes(t.id) && !sim.progress.shot.has(t.id)).map((t) => ({ x: t.x, y: t.y + 0.5, z: t.z })));
    if ('item' in m) { const i = sim.level.interactables.find((x) => x.id === m.item); if (!i) return null; const at = sim.progress.placeOf(i); return { x: at.x, y: (at.y ?? terrainHeight(at.x, at.z)) + (i.from ? 2.3 : 1.3), z: at.z }; }
    return { x: m.x, y: terrainHeight(m.x, m.z) + (m.up ?? 1.9), z: m.z };
  }
}
