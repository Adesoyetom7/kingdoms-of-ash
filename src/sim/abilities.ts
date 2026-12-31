import { ABILITIES, type AbilityId } from '../config/abilities';
import type { Simulation } from './simulation';
import { setState } from './state';

export interface AbilityHooks { start?(sim: Simulation): void; peak?(sim: Simulation): void; end?(sim: Simulation): void; tick?(sim: Simulation, dt: number): void }

/** Which powers Ade has, which is running, and what each one does. Story progress decides what is unlocked. */
export class Abilities {
  readonly unlocked = new Set<AbilityId>();
  selected: AbilityId = 'ancestralAwakening';
  private hooks = new Map<AbilityId, AbilityHooks[]>();
  private left = new Map<AbilityId, number>(); private rest = new Map<AbilityId, number>();
  constructor(private sim: Simulation) {}

  on(id: AbilityId, h: AbilityHooks) { this.hooks.set(id, [...(this.hooks.get(id) ?? []), h]); }
  active(id: AbilityId) { return (this.left.get(id) ?? 0) > 0; }
  private call(id: AbilityId, phase: 'start' | 'peak' | 'end') { for (const h of this.hooks.get(id) ?? []) h[phase]?.(this.sim); this.sim.emit({ type: 'ability', id, phase }); }

  tryUse(id = this.selected): boolean {
    const d = ABILITIES[id];
    if (!this.unlocked.has(id) || !d.performed || this.active(id) || (this.rest.get(id) ?? 0) > 0) return false;
    if (d.companion && !this.sim.actors.some((a) => a.faction === 'ally')) return false;
    setState(this.sim.hero, 'ability', d.duration, { ability: id });
    this.call(id, 'start');
    return true;
  }
  /** Called by the controller when the performance reaches its peak. */
  release(id: AbilityId) { this.left.set(id, Math.max(0.01, ABILITIES[id].lasts)); this.call(id, 'peak'); }
  update(dt: number) {
    for (const [id, t] of this.rest) this.rest.set(id, Math.max(0, t - dt));
    for (const [id, t] of this.left) {
      if (t <= 0) continue;
      for (const h of this.hooks.get(id) ?? []) h.tick?.(this.sim, dt);
      this.left.set(id, t - dt);
      if (t - dt <= 0) this.finish(id);
    }
  }
  private finish(id: AbilityId) { this.left.set(id, 0); this.rest.set(id, ABILITIES[id].rest); this.call(id, 'end'); }
  /** Ends everything. Used on death and return. */
  reset() { for (const [id, t] of this.left) if (t > 0) this.finish(id); this.rest.clear(); }
}
