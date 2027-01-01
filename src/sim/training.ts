import { ATTACKS } from '../config/attacks';
import type { EnemyKind } from '../config/enemies';
import { PLAYER } from '../config/tuning';
import type { LevelDef } from '../level/types';
import { alive, strike } from './combat';
import { setMode } from './enemy';
import type { Simulation } from './simulation';
import { setState } from './state';
import type { Actor } from './types';

/** The Throne Court with nobody in it: flat, wide, and it needs no new art. */
export const trainingLevel = (l: LevelDef): LevelDef => ({ ...l, loadout: ['bow', 'ashboundBlade', 'oathkeeper'], spawns: [], triggers: [], objectives: [], barriers: [], targets: [], arenas: [], checkpoints: [{ id: 'training', x: l.arena.x, z: l.arena.z + 5, yaw: Math.PI }], start: 'training' });

/** `null` leaves the foe to its own mind, `still` makes it a post to cut at, an attack id repeats that one attack. */
export type Drill = null | 'still' | string;
export const DRILLS: Record<EnemyKind, string[]> = {
  straggler: ['stragglerJab', 'stragglerRush', 'stragglerKick'], commander: ['cmdCut', 'cmdString', 'cmdKick', 'cmdJudgment', 'cmdRise'],
  soldier: ['soldierSlash', 'soldierHeavy', 'soldierDouble', 'soldierTriple'], brute: ['bruteSweep', 'bruteBackhand', 'bruteHammer', 'bruteSlam'], general: ['genCut', 'genCleave', 'genReap', 'genKick', 'genRise', 'genSlam', 'genJudgment', 'genFury'], guardian: ['eliteCut1', 'eliteDelay', 'eliteThrust'],
};

/** The Ashbound trial: how many soldiers come in each wave. */
export const TRIAL = [1, 2, 3, 5];
const COUNT = ['', 'One soldier', 'Two soldiers', 'Three soldiers', '', 'Five soldiers'];

/** Practice tools laid over an ordinary simulation. Everything still goes through the real combat code. */
export class Training {
  kind: EnemyKind = 'soldier'; count = 1; drill: Drill = 'still';
  endless = true; tireless = false; weakened = false;
  /** Which wave of the trial is on, or -1 when there is no trial. */
  wave = -1; private fell = false;
  private wait = 0; private gone = 0;
  constructor(private sim: Simulation) {
    sim.afterStep = (dt) => this.update(dt);
    sim.abilities.unlocked.add('ancestralWrath');
    this.reset();
  }
  private get foes() { return this.sim.actors.filter((a) => a.brain); }

  reset() {
    const { sim } = this, { x, z } = sim.level.arena;
    for (const e of [...this.foes]) sim.removeEnemy(e);
    sim.clock.reset(); this.wait = 1.2; this.gone = 0; if (this.wave >= 0) return this.muster();
    for (let i = 0; i < this.count; i++) {
      const e = sim.spawn({ id: `drill-${i}`, kind: this.kind, x: x + (i - (this.count - 1) / 2) * 2.6, z: z - 0.5, yaw: 0, behaviour: 'idle' });
      setMode(e, 'positioning'); e.brain!.awareness = 1; e.brain!.seen = { ...sim.hero.pos };
    }
  }
  startTrial() { const { sim } = this; this.wave = 0; if (sim.hero.state.name === 'dead') sim.respawn(); sim.hero.hp = PLAYER.maxHp; sim.player.stamina = sim.player.maxStamina; sim.player.heals = PLAYER.heal.charges; this.reset(); }
  /** Brings a wave on in a loose arc at the far side of the court, already on their way. */
  private muster() {
    const { sim } = this, { x, z } = sim.level.arena, n = TRIAL[this.wave];
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.42, e = sim.spawn({ id: `wave-${this.wave}-${i}`, kind: 'soldier', x: x + Math.sin(a) * 8, z: z - Math.cos(a) * 6 - 0.5, yaw: 0, behaviour: 'idle' }); e.brain!.cooldown = 0.6; setMode(e, 'alerted'); e.brain!.awareness = 1; e.brain!.seen = { ...sim.hero.pos }; }
    sim.emit({ type: 'place', title: COUNT[n], subtitle: `Wave ${this.wave + 1} of ${TRIAL.length}` });
  }
  private trial(dt: number) {
    const { sim } = this, dead = sim.hero.state.name === 'dead';
    // Fall, and the same wave is waiting when he gets up.
    if (this.fell && !dead) { this.fell = false; this.reset(); return; } this.fell = dead; if (dead) return;
    this.gone = this.foes.every((e) => !alive(e)) ? this.gone + dt : 0; if (this.gone < 4) return;
    if (++this.wave < TRIAL.length) { sim.hero.hp = Math.min(sim.hero.maxHp, sim.hero.hp + 45); sim.player.heals = PLAYER.heal.charges; this.reset(); return; }
    this.wave = -1; this.gone = 0; this.count = 0; this.reset(); sim.emit({ type: 'place', title: 'The company is at rest', subtitle: 'Trial complete' });
  }
  set(p: Partial<Pick<Training, 'kind' | 'count' | 'drill' | 'endless' | 'tireless' | 'weakened'>>) {
    const kindChanged = p.kind && p.kind !== this.kind; Object.assign(this, p); this.wave = -1; if (kindChanged && this.drill && this.drill !== 'still') this.drill = DRILLS[this.kind][0];
    this.sim.hero.hp = this.weakened ? PLAYER.maxHp * 0.2 : PLAYER.maxHp;
    this.reset();
  }
  /** Throws Ade to the ground through the ordinary damage path, to watch the fall and the rise. */
  knockDown() {
    const { sim } = this, foe = this.foes[0]; if (!foe) return; const hp = sim.hero.hp;
    if (sim.hero.state.name !== 'move') setState(sim.hero, 'move'); sim.player.invuln = 0; sim.hero.hp = 999;
    strike(sim, foe, sim.hero, { ...ATTACKS.bruteSlam, damage: 0 }); sim.hero.hp = hp;
  }
  /** Opens the nearest foe to an execution. */
  breakFoe() { const e = this.foes.find((a) => alive(a) && a.state.name !== 'broken' && a.state.name !== 'executed'); if (e) { e.posture = e.maxPosture - 1; strike(this.sim, this.sim.hero, e, { ...ATTACKS.light1, damage: 0, hitstop: 0 }); } }

  private update(dt: number) {
    const { sim } = this, h = sim.hero;
    if (this.endless && h.state.name !== 'dead') h.hp = Math.max(h.hp, this.weakened ? PLAYER.maxHp * 0.2 : PLAYER.maxHp);
    if (this.tireless) { sim.player.stamina = sim.player.maxStamina; sim.player.exhausted = false; }
    if (this.endless) sim.player.heals = PLAYER.heal.charges;
    if (this.wave >= 0) return this.trial(dt);
    const busy = this.foes.some((e) => e.state.name === 'attack');
    for (const e of this.foes) this.lead(e, busy);
    this.wait -= dt;
    // A fallen foe is replaced a moment later.
    this.gone = this.foes.length && this.foes.every((e) => !alive(e)) ? this.gone + dt : 0;
    if (this.gone > 3) this.reset();
  }
  private lead(e: Actor, busy: boolean) {
    const b = e.brain!; if (!alive(e)) return;
    if (this.endless && e.hp > 0 && e.sinceHurt > 2.5 && e.state.name === 'move') e.hp = e.maxHp;
    b.held = this.drill === 'still'; if (this.drill === null) return;
    b.cooldown = 9; b.nextAttack = null; if (b.hasToken && e.state.name === 'move') b.hasToken = false;
    if (this.drill === 'still' || busy || this.wait > 0 || e.state.name !== 'move' || this.sim.hero.state.name === 'dead') return;
    const atk = ATTACKS[this.drill], d = Math.hypot(e.pos.x - this.sim.hero.pos.x, e.pos.z - this.sim.hero.pos.z);
    if (!atk || d > atk.range + atk.lunge + 0.4) return;
    setState(e, 'attack', atk.windup + atk.active + atk.recovery, { attack: atk });
    this.sim.emit({ type: 'telegraph', actor: e.id, perilous: !atk.blockable }); this.wait = 2.6;
  }
}
