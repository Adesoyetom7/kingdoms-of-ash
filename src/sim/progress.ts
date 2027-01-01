import { BOW } from '../config/arsenal';
import type { Arm } from '../config/arsenal';
import { PLAYER } from '../config/tuning';
import type { Arena, Barrier, Checkpoint, Interactable, TraversalLink, Trigger, TriggerAction } from '../level/types';
import { terrainHeight } from '../level/terrain';
import { alive } from './combat';
import { clamp, dist2D } from './math';
import { Quest } from './quest';
import type { Simulation } from './simulation';
import { setState } from './state';
import { ledgeClear, startLink } from './traversal';

export interface Prompt { text: string; key: 'E'; blocked?: boolean }
/** Everything a saved game keeps. Plain data, so it can go anywhere. */
export interface Save { v: 2 | 3; checkpoint: string; quest: number; taken: string[]; shot: string[]; fired: string[]; scenes: string[]; opened: string[]; fallen: string[]; lore: string[]; owned: Arm[]; weapon: Arm; arrows: number; gate: boolean }

/** Everything about the level that changes as Ade moves through it. Driven entirely by level data. */
export class Progress {
  checkpoint: Checkpoint;
  readonly quest: Quest;
  gate = 0; // 0 closed .. 1 open
  gateMoving = false;
  /** The closed fight that is on. */
  sealed: Arena | null = null;
  shrineLit = false;
  readLore = new Set<string>();
  /** Things already picked up, by interactable, and targets already struck. */
  taken = new Set<string>(); shot = new Set<string>();
  /** Ways that have been opened, and for how long each has been opening. */
  opened = new Set<string>(); readonly opening = new Map<string, number>();
  victory = false;
  fired = new Set<string>();
  seenCutscenes = new Set<string>();

  constructor(private sim: Simulation) {
    this.checkpoint = this.sim.level.checkpoints.find((c) => c.id === this.sim.level.start)!; this.quest = new Quest(sim);
  }
  get objective() { return this.quest.current?.text ?? ''; }

  update(dt: number) {
    const { sim } = this, p = sim.hero.pos;
    for (const [id, t] of this.opening) this.opening.set(id, t + dt);
    // A cutscene walks people through places the player has not reached yet. Nothing there may count.
    if (!sim.cutscene && sim.hero.state.name !== 'dead') {
      for (const t of sim.level.triggers) {
        if (this.fired.has(t.id) || p.x < t.minX || p.x > t.maxX || p.z < t.minZ || p.z > t.maxZ || (t.when && !this.quest.holds(t.when))) continue;
        this.fired.add(t.id);
        this.run(t);
      }
      for (const b of sim.level.barriers) if (!this.opened.has(b.id) && this.quest.holds(b.opens)) this.open(b);
      this.quest.update();
    }
    if (this.gateMoving) {
      const g = sim.level.gate;
      this.gate = clamp(this.gate + dt / g.openTime, 0, 1);
      sim.physics.setMover('gate', sim.gateY - this.gate * g.height * 1.02);
      if (this.gate >= 1) { this.gateMoving = false; sim.emit({ type: 'gate', phase: 'done' }); }
    }
  }

  private run(t: Trigger) { for (const a of t.actions) this.act(a); }
  /** The ancestors' blessing. It is kept as one entry in `taken`, and what it gives is set rather than added, so kneeling, dying or loading a save again can never give more. */
  bless() {
    const { sim } = this, h = sim.hero, pc = sim.player; this.taken.add('blessing'); pc.blessed = true; h.maxHp = PLAYER.blessing.maxHp; sim.abilities.unlocked.add('ancestralWrath'); this.shrineLit = true;
  }
  act(a: TriggerAction) {
    const { sim } = this;
    if (a.type === 'checkpoint') return this.setCheckpoint(a.id, false);
    if (a.type === 'cutscene') return this.playCutscene(a.id);
    if (a.type === 'end') this.victory = true;
    sim.emit(a);
  }

  /** A way opens, for good. A bridge that was no floor becomes one; anything else stops being a wall. */
  open(b: Barrier, silent = false) {
    if (this.opened.has(b.id)) return; this.opened.add(b.id); this.opening.set(b.id, silent ? 99 : 0);
    const { sim } = this; sim.physics.setMover(`way:${b.id}`, b.look === 'bridge' ? b.y - 0.25 : b.y + b.h / 2, b.look === 'bridge'); if (b.look === 'bridge') sim.physics.setMover(`edge:${b.id}`, b.y + 1, false);
    if (!silent) sim.emit({ type: 'barrier', id: b.id });
  }

  playCutscene(id: string) {
    const { sim } = this, c = sim.level.cutscenes.find((x) => x.id === id)!, arena = c.wakes ? sim.level.arenas.find((a) => a.boss === c.wakes) : undefined;
    if (arena) this.seal(arena);
    const finish = () => { if (c.wakes) { const e = sim.foe(c.wakes); if (e) sim.wake(e); } for (const a of c.then ?? []) this.act(a); };
    if (this.seenCutscenes.has(id)) return finish();
    this.seenCutscenes.add(id);
    if (c.lines) sim.emit({ type: 'say', lines: c.lines });
    sim.startCutscene(c, finish);
  }

  seal(arena: Arena | null) {
    if (this.sealed === arena) return;
    const { sim } = this, on = !!arena; for (const a of sim.level.arenas) a.seals.forEach((_, i) => sim.physics.setMover(`seal:${a.id}:${i}`, sim.sealY(a, i), a === arena));
    this.sealed = arena; sim.emit({ type: 'seal', on });
  }

  setCheckpoint(id: string, rest: boolean) {
    const { sim } = this; this.checkpoint = sim.level.checkpoints.find((c) => c.id === id)!; this.resupply();
    sim.emit({ type: 'checkpoint', id, rest });
  }
  /** Every place of safety fills the gourds and makes the quiver up to a fair number. */
  resupply() { const pc = this.sim.player, h = this.sim.hero; pc.heals = Math.max(pc.heals, this.checkpoint.stocked ? PLAYER.heal.most : PLAYER.heal.charges); if (pc.owned.has('bow')) pc.arrows = Math.max(pc.arrows, BOW.rest); h.hp = Math.max(h.hp, h.maxHp * (this.checkpoint.stocked ? 1 : 0.6)); }

  /** Where a thing is now. A fallen guard's blade lies where he fell. */
  placeOf(i: Interactable): { x: number; z: number; y?: number } { const e = i.from ? this.sim.foe(i.from) : null; return e ? e.pos : i; }
  private used(i: Interactable) {
    if (i.when && !this.quest.holds(i.when)) return true;
    if (i.kind === 'winch') return this.gate > 0 || this.gateMoving;
    if (i.kind === 'shrine' || i.kind === 'lore') return false;
    if (i.restocks && this.taken.has(i.id)) return this.sim.player.arrows >= BOW.rest;
    return this.taken.has(i.id) || (!!i.from && !this.sim.fallen.has(i.from));
  }
  /** Things still lying there to be taken. The picture draws these. */
  left(i: Interactable) { return !!i.restocks || !this.used(i); }

  nearInteractable(): Interactable | null {
    const p = this.sim.hero.pos;
    return this.sim.level.interactables.find((i) => { if (this.used(i)) return false; const at = this.placeOf(i); return dist2D(p, at) < i.radius && Math.abs((at.y ?? terrainHeight(at.x, at.z)) - p.y) < 1.6; }) ?? null;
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
    if (sim.takedownTarget()) return { text: 'Take down', key: 'E' };
    if (sim.executable()) return { text: 'Execute', key: 'E' };
    const l = this.nearLink();
    if (l && ledgeClear(sim, l.link, l.reverse)) return { text: l.reverse ? l.link.promptBack : l.link.prompt, key: 'E' };
    const i = this.nearInteractable();
    if (!i) return null;
    if (sim.inCombat && i.kind !== 'lore' && i.kind !== 'supply') return { text: 'Not while enemies hunt you', key: 'E', blocked: true };
    return { text: i.prompt, key: 'E' };
  }

  tryInteract(): boolean {
    const { sim } = this, p = sim.hero;
    const l = this.nearLink();
    if (l) return startLink(sim, l);
    const i = this.nearInteractable();
    if (!i || (sim.inCombat && i.kind !== 'lore' && i.kind !== 'supply')) return false;
    sim.player.crouching = false; const at = this.placeOf(i);
    setState(p, 'interact', { winch: 2.6, shrine: 2.2, pickup: 1.8, altar: 2.4, lore: 0.7, supply: 1.3 }[i.kind], { interactable: { ...i, x: at.x, z: at.z }, variant: { shrine: 1, winch: 2, pickup: 3, altar: 1, lore: 0, supply: 3 }[i.kind] });
    return true;
  }

  finishInteract(i: Interactable) {
    const { sim } = this;
    if (i.kind === 'lore') { this.readLore.add(i.loreId!); sim.emit({ type: 'lore', id: i.loreId! }); }
    if (i.kind === 'shrine') {
      const first = !!i.blesses && !this.taken.has('blessing'); this.shrineLit = true;
      if (first) { this.bless(); if (sim.player.owned.has('oathkeeper')) sim.player.weapon = 'oathkeeper'; }
      sim.hero.hp = sim.hero.maxHp; sim.player.stamina = sim.player.maxStamina; sim.player.exhausted = false;
      this.setCheckpoint(i.id, true); if (first) this.playCutscene(i.blesses!);
    }
    if (i.kind === 'supply') {
      const pc = sim.player, heals = this.taken.has(i.id) ? 0 : Math.min(PLAYER.heal.most - pc.heals, i.heals ?? 0), arrows = pc.owned.has('bow') ? Math.min(BOW.most - pc.arrows, i.arrows ?? 0) : 0;
      if (heals + arrows > 0) this.taken.add(i.id); pc.heals += heals; pc.arrows += arrows; sim.emit({ type: 'supply', heals, arrows, at: { x: i.x, y: terrainHeight(i.x, i.z), z: i.z } });
    }
    if (i.kind === 'pickup' || i.kind === 'altar') {
      this.taken.add(i.id); if (i.gives) sim.give(i.gives); if (i.kind === 'altar') { sim.hero.hp = sim.hero.maxHp; sim.player.heals = PLAYER.heal.charges; this.shrineLit = true; }
    }
    if (i.kind === 'winch') {
      this.gateMoving = true; this.taken.add(i.id);
      sim.emit({ type: 'gate', phase: 'start' });
      this.playCutscene('gate');
    }
    for (const a of i.then ?? []) this.act(a);
  }

  onRespawn() { if (this.checkpoint.stocked) this.resupply(); this.seal(null); for (const a of this.sim.level.arenas) if (!this.sim.fallen.has(a.boss)) this.fired.delete(`t-${a.id}`); }

  save(): Save {
    const pc = this.sim.player; return { v: 3, checkpoint: this.checkpoint.id, quest: this.quest.index, taken: [...this.taken], shot: [...this.shot], fired: [...this.fired], scenes: [...this.seenCutscenes], opened: [...this.opened], fallen: [...this.sim.fallen], lore: [...this.readLore], owned: [...pc.owned], weapon: pc.weapon, arrows: pc.arrows, gate: this.gate > 0 };
  }
  /** Puts a fresh simulation where a saved one was. */
  restore(s: Save) {
    const { sim } = this, L = sim.level; this.taken = new Set(s.taken); this.shot = new Set(s.shot); this.fired = new Set(s.fired); this.seenCutscenes = new Set(s.scenes); this.readLore = new Set(s.lore);
    this.checkpoint = L.checkpoints.find((c) => c.id === s.checkpoint) ?? this.checkpoint;
    for (const b of L.barriers) if (s.opened.includes(b.id)) this.open(b, true);
    if (s.gate) { this.gate = 1; sim.physics.setMover('gate', sim.gateY - L.gate.height * 1.02); }
    for (const id of s.fallen) { sim.fallen.add(id); const e = sim.foe(id); if (e && alive(e)) sim.removeEnemy(e); }
    for (const a of s.owned) sim.player.give(a); sim.player.weapon = s.weapon; sim.player.swap = 0; sim.player.arrows = s.arrows; if (this.taken.has('oathkeeper')) this.shrineLit = true;
    // Journeys saved before there was a blessing: its objective is now in the list, and whoever is already past the shrine has earned it.
    let quest = s.quest; const kneel = L.objectives.findIndex((o) => o.id === 'kneel'); if (s.v === 2 && kneel >= 0 && quest > kneel) { quest++; this.taken.add('blessing'); }
    if (this.taken.has('blessing')) this.bless();
    sim.respawn(); this.quest.to(Math.min(quest, L.objectives.length), true); this.resupply();
  }
}
