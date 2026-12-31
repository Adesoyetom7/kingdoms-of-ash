import { PLAYER } from '../config/tuning';
import type { Checkpoint, Interactable, TraversalLink, Trigger, TriggerAction } from '../level/types';
import { terrainHeight } from '../level/terrain';
import { clamp, dist2D } from './math';
import type { Simulation } from './simulation';
import { setState } from './state';

export interface Prompt { text: string; key: 'E'; blocked?: boolean }

/** Everything about the level that changes as Ade moves through it. Driven entirely by level data. */
export class Progress {
  checkpoint: Checkpoint;
  objective = '';
  gate = 0; // 0 closed .. 1 open
  gateMoving = false;
  sealed = false;
  shrineLit = false;
  readLore = new Set<string>();
  victory = false;
  private fired = new Set<string>();
  private seenCutscenes = new Set<string>();

  constructor(private sim: Simulation) {
    this.checkpoint = this.sim.level.checkpoints.find((c) => c.id === this.sim.level.start)!;
  }

  update(dt: number) {
    const { sim } = this, p = sim.hero.pos;
    for (const t of sim.level.triggers) {
      if (this.fired.has(t.id) || p.x < t.minX || p.x > t.maxX || p.z < t.minZ || p.z > t.maxZ) continue;
      this.fired.add(t.id);
      this.run(t);
    }
    if (this.gateMoving) {
      const g = sim.level.gate;
      this.gate = clamp(this.gate + dt / g.openTime, 0, 1);
      sim.physics.setMover('gate', sim.gateY + this.gate * g.height * 0.93);
      if (this.gate >= 1) { this.gateMoving = false; sim.emit({ type: 'gate', phase: 'done' }); }
    }
  }

  private run(t: Trigger) { for (const a of t.actions) this.act(a); }
  private act(a: TriggerAction) {
    const { sim } = this;
    if (a.type === 'checkpoint') return this.setCheckpoint(a.id, false);
    if (a.type === 'cutscene') return this.playCutscene(a.id);
    if (a.type === 'objective') this.objective = a.text;
    sim.emit(a);
  }

  playCutscene(id: string) {
    const { sim } = this, c = sim.level.cutscenes.find((x) => x.id === id)!;
    if (id === 'guardian-intro') this.seal(true);
    const finish = () => { if (c.wakes) { const e = sim.actors.find((x) => x.brain?.spawn.id === c.wakes); if (e) sim.wake(e); } };
    if (this.seenCutscenes.has(id)) return finish();
    this.seenCutscenes.add(id);
    if (c.lines) sim.emit({ type: 'say', lines: c.lines });
    sim.startCutscene(c, finish);
  }

  seal(on: boolean) {
    if (this.sealed === on) return;
    this.sealed = on;
    this.sim.physics.setMover('seal', this.sim.sealY, on);
    this.sim.emit({ type: 'seal', on });
  }

  setCheckpoint(id: string, rest: boolean) {
    this.checkpoint = this.sim.level.checkpoints.find((c) => c.id === id)!;
    this.sim.emit({ type: 'checkpoint', id, rest });
  }

  private used(i: Interactable) { return i.kind === 'winch' && (this.gate > 0 || this.gateMoving); }

  nearInteractable(): Interactable | null {
    const p = this.sim.hero.pos;
    return this.sim.level.interactables.find((i) => !this.used(i) && dist2D(p, i) < i.radius && Math.abs(terrainHeight(i.x, i.z) - p.y) < 1.6) ?? null;
  }
  nearLink(): { link: TraversalLink; reverse: boolean } | null {
    const p = this.sim.hero.pos;
    for (const link of this.sim.level.links) {
      const near = (v: { x: number; y: number; z: number }) => dist2D(p, v) < 1.55 && Math.abs(p.y - v.y) < 0.9;
      if (near(link.from)) return { link, reverse: false };
      if (near(link.to)) return { link, reverse: true };
    }
    return null;
  }

  prompt(): Prompt | null {
    const { sim } = this;
    if (!['move', 'block'].includes(sim.hero.state.name) || sim.cutscene) return null;
    if (sim.executable()) return { text: 'Execute', key: 'E' };
    const l = this.nearLink();
    if (l) return { text: l.reverse ? l.link.promptBack : l.link.prompt, key: 'E' };
    const i = this.nearInteractable();
    if (!i) return null;
    if (sim.inCombat && i.kind !== 'lore') return { text: 'Not while enemies hunt you', key: 'E', blocked: true };
    return { text: i.prompt, key: 'E' };
  }

  tryInteract(): boolean {
    const { sim } = this, p = sim.hero;
    const l = this.nearLink();
    if (l) {
      const dur = l.link.kind === 'leap' ? 0.95 : l.reverse ? 0.75 : 1.35;
      setState(p, 'traverse', dur, l);
      sim.emit({ type: 'traverse', actor: p.id, kind: l.link.kind });
      return true;
    }
    const i = this.nearInteractable();
    if (!i || (sim.inCombat && i.kind !== 'lore')) return false;
    setState(p, 'interact', i.kind === 'winch' ? 2.6 : i.kind === 'shrine' ? 2.2 : 0.7, { interactable: i, variant: i.kind === 'shrine' ? 1 : i.kind === 'winch' ? 2 : 0 });
    return true;
  }

  finishInteract(i: Interactable) {
    const { sim } = this;
    if (i.kind === 'lore') { this.readLore.add(i.loreId!); sim.emit({ type: 'lore', id: i.loreId! }); }
    if (i.kind === 'shrine') {
      this.shrineLit = true;
      sim.hero.hp = sim.hero.maxHp; sim.player.heals = PLAYER.heal.charges; sim.player.stamina = PLAYER.maxStamina;
      this.setCheckpoint('shrine', true);
    }
    if (i.kind === 'winch') {
      this.gateMoving = true; this.objective = 'Enter the palace';
      sim.emit({ type: 'gate', phase: 'start' });
      sim.emit({ type: 'objective', text: this.objective });
      this.playCutscene('gate');
    }
  }

  onRespawn() {
    this.seal(false);
    this.fired.delete('t-court');
  }
}
