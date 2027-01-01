import { alive } from './combat';
import { engaged } from './enemy';
import { dist2D, yawTo } from './math';
import type { Simulation } from './simulation';
import { emptyInput, type Actor, type InputFrame } from './types';

type Goal = { x: number; z: number; /** Crouched and slow, for getting close unheard. */ quiet?: boolean } | { use: string } | { wait: 'gate' | 'guardian' } | { takedown: string };
/** South-to-north route through the slice, touching every required interaction. */
const ROUTE: Goal[] = [
  { x: -0.4, z: 4 }, { x: 1.2, z: -6 }, { x: 3.4, z: -20 }, { x: 4.7, z: -33 }, { x: 1.2, z: -36.6 }, { use: 'bow' },
  { x: 3.8, z: -40, quiet: true }, { x: 4.6, z: -46, quiet: true }, { x: 5, z: -51, quiet: true }, { takedown: 'village-1' }, { use: 'blade' },
  { x: 6, z: -57 }, { x: 2.4, z: -67 }, { x: 0.8, z: -73 }, { x: -5, z: -76.4 }, { x: -5, z: -82 }, { use: 'oathkeeper' }, { use: 'shrine' }, { x: -5, z: -81.6 }, { x: -5, z: -76.2 }, { x: 3.4, z: -76.4 }, { x: 3.4, z: -86 }, { x: 0, z: -89.4 }, { x: 0, z: -95.9 },
  { use: 'leap' }, { x: 0.8, z: -104.2 }, { x: 0.9, z: -109.8 }, { x: 0.7, z: -111.6 }, { use: 'climb' }, { x: 0, z: -118 }, { x: -3, z: -129 },
  { x: -8, z: -139 }, { x: -8.3, z: -141.4 }, { use: 'winch' }, { x: -7.8, z: -140.6 }, { x: -7.6, z: -137 }, { x: 0, z: -138 }, { wait: 'gate' }, { x: 0, z: -150 }, { x: 0, z: -165 }, { x: 0, z: -170 }, { wait: 'guardian' },
];

/**
 * Plays the slice through the same InputFrame a person uses. Used by the automated playthrough and for
 * soak-testing tuning changes. `skill` is the chance that it reacts to an incoming attack at all.
 */
export class Bot {
  step = 0;
  /** Waits where it is between fights instead of walking the route. */
  stay = false;
  private reacted = -1;
  private tick = 0;
  private stuck = 0;
  constructor(private sim: Simulation, private skill = 1, private random: () => number = Math.random) {}

  next(): InputFrame {
    const { sim } = this, i = emptyInput(), h = sim.hero;
    this.tick++;
    if (sim.cutscene) return i;
    if (h.state.name === 'dead') { if (sim.canRespawn) { sim.respawn(); this.step = this.nearestStep(); } return i; }
    const foes = sim.actors.filter((a) => a.brain && alive(a) && engaged(a) && dist2D(a.pos, h.pos) < 16 && Math.abs(a.pos.y - h.pos.y) < 2.5);
    if (foes.length) return this.fight(i, foes.sort((a, b) => dist2D(a.pos, h.pos) - dist2D(b.pos, h.pos)));
    return this.stay ? i : this.travel(i);
  }

  private nearestStep() {
    let best = 0, d = Infinity;
    ROUTE.forEach((g, n) => { if ('x' in g && dist2D(g, this.sim.hero.pos) < d) { d = dist2D(g, this.sim.hero.pos); best = n; } });
    return best;
  }

  private go(i: InputFrame, yaw: number, mag = 1) { i.moveX = Math.sin(yaw) * mag; i.moveZ = Math.cos(yaw) * mag; i.lookYaw = yaw; }

  private travel(i: InputFrame): InputFrame {
    const { sim } = this, h = sim.hero, g = ROUTE[this.step];
    if (h.state.name !== 'move' || !g) return i;
    if (h.hp < 120 && sim.player.heals > 0) { i.pressed.heal = true; return i; }
    if ('use' in g) {
      this.step++;
      if ((g.use === 'winch' && sim.progress.gate > 0) || sim.progress.taken.has(g.use)) return i;
      if (g.use === 'blade' && dist2D(h.pos, sim.actors.find((a) => a.brain?.spawn.id === 'village-1')!.pos) > 1.8) { this.step--; this.go(i, yawTo(h.pos, sim.actors.find((a) => a.brain?.spawn.id === 'village-1')!.pos)); return i; }
      i.pressed.interact = true;
      return i;
    }
    if ('wait' in g) { if (g.wait === 'gate' && sim.progress.gate >= 1) this.step++; return i; }
    if ('takedown' in g) { // right behind him, unheard; if that fails the fight takes over and the next step takes the blade
      const e = sim.actors.find((a) => a.brain?.spawn.id === g.takedown); if (!e || !alive(e)) { this.step++; return i; }
      if (sim.takedownTarget()) { i.pressed.interact = true; return i; } this.go(i, yawTo(h.pos, e.pos), 0.6); return i;
    }
    const d = dist2D(h.pos, g); if (!!g.quiet !== sim.player.crouching && this.tick % 30 === 0) i.pressed.crouch = true;
    i.sprint = !g.quiet && d > 1.6;
    if (d < 0.45) { this.step++; this.stuck = 0; return i; }
    this.stuck = Math.hypot(h.pos.x - h.prev.x, h.pos.z - h.prev.z) < 0.004 ? this.stuck + 1 : 0;
    this.go(i, Math.atan2(g.x - h.pos.x, g.z - h.pos.z) + (this.stuck > 40 ? 1.2 : 0), d < 1.2 ? 0.5 : 1);
    return i;
  }

  private fight(i: InputFrame, foes: Actor[]): InputFrame {
    const { sim } = this, h = sim.hero, f = foes[0], d = dist2D(h.pos, f.pos), to = yawTo(h.pos, f.pos);
    i.lookYaw = to;
    if (sim.player.lockId === null && this.tick % 20 === 0) i.pressed.lock = true;
    if (sim.executable()) { i.pressed.interact = true; return i; }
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
    if (h.hp < 110 && sim.player.heals > 0 && d > 3) { i.pressed.heal = true; return i; }
    if (d > (sim.player.weapon === 'fists' ? 1.1 : 2.0) + f.radius * 0.6) { this.go(i, to); i.sprint = d > 4; }
    else if (this.tick % 9 === 0 && sim.player.stamina > 28) i.pressed[sim.player.combo >= 2 && f.brain!.def.armored ? 'heavy' : 'light'] = true;
    return i;
  }
}
