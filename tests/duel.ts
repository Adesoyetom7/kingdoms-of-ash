import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import type { Arm } from '../src/config/arsenal';
import { ATTACKS } from '../src/config/attacks';
import { Simulation } from '../src/sim/simulation';
import { setState } from '../src/sim/state';
import { emptyInput, type Actor, type InputFrame, type SimEvent } from '../src/sim/types';

/** One enemy facing Ade on open ground, with its AI quiet unless a test starts an attack. */
export async function duel(kind: 'soldier' | 'brute' | 'guardian' | 'commander' | 'general', gap = 1.8, arm: Arm = 'oathkeeper') {
  const spawn = { id: 'dummy', kind, x: 0, z: 0, yaw: 0, behaviour: 'idle' as const };
  const sim = await Simulation.create({ ...FALLEN_HOMELAND, loadout: [arm], spawns: [spawn], triggers: [], structures: [] });
  const foe = sim.actors.find((a) => a.brain)!;
  for (const [a, z] of [[sim.hero, gap], [foe, 0]] as [Actor, number][]) { a.pos = { x: 0, y: a.pos.y, z }; a.pos.y = 0.3; sim.physics.place(a); }
  sim.hero.yaw = Math.PI; foe.yaw = 0;
  foe.brain!.mode = 'positioning'; foe.brain!.awareness = 1; foe.brain!.shieldRest = 1e9; foe.brain!.cooldown = 1e9;
  const events: SimEvent[] = [];
  const run = (seconds: number, input: Partial<InputFrame> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      sim.step({ ...emptyInput(), ...input, pressed: i === 0 ? input.pressed ?? {} : {} });
      events.push(...sim.drain());
    }
  };
  const attack = (id: string) => { const a = ATTACKS[id]; setState(foe, 'attack', a.windup + a.active + a.recovery, { attack: a }); };
  const saw = (t: SimEvent['type']) => events.filter((e) => e.type === t).length;
  run(0.1);
  return { sim, foe, run, attack, saw, events };
}

