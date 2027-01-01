import { ARSENAL } from '../src/config/arsenal';
import { describe, expect, it } from 'vitest';
import { ATTACKS } from '../src/config/attacks';
import { hitImpact, IMPACT, type Impact } from '../src/config/impact';
import { TIME } from '../src/config/tuning';
import { edgeOf, WEAPONS } from '../src/config/weapons';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { sweepBlade } from '../src/sim/bladeSweep';
import { hasBlade } from '../src/sim/heroMotion';
import { Simulation } from '../src/sim/simulation';
import { TimeDilation } from '../src/sim/timeDilation';
import { Training, trainingLevel } from '../src/sim/training';
import type { Actor } from '../src/sim/types';

const STEP = 1 / 60;
/** Furthest an ordinary foe can stand, straight ahead, and still be cut by a swing on the spot. */
const reach = (id: string) => {
  let best = 0; const atk = ATTACKS[id];
  for (let g = 0.8; g < 2.6; g += 0.05) for (let i = 1; i < 90; i++) {
    const at = { x: 0, y: 0, z: 0 }, me = { pos: at, prev: at, yaw: 0, prevYaw: 0, state: { t: i * STEP } } as unknown as Actor, foe = { id: 2, pos: { x: 0, y: 0, z: g }, radius: 0.36, height: 1.85 } as Actor;
    if (sweepBlade(me, atk, STEP, ARSENAL.oathkeeper.cut, [foe]).length) { best = g; break; }
  }
  return best;
};

describe('the Oathkeeper', () => {
  it('is held by the handle, with the guard and the whole blade in front of the hand', () => {
    const [from, to] = edgeOf(WEAPONS.oathkeeper); expect(from).toBeGreaterThan(0.12); expect(to - from).toBeCloseTo(0.605, 2);
    // From pommel to tip the file is 0.95 m; the grip has to be in its handle, not at its middle.
    expect(WEAPONS.oathkeeper.points.grip[1]).toBeGreaterThan(0.24); expect(WEAPONS.oathkeeper.points.grip[1]).toBeLessThan(0.4);
  });
  it('cuts what stands ahead in every one of Ade’s attacks', () => { for (const id of Object.keys(ATTACKS).filter((i) => hasBlade(i) && !ATTACKS[i].shock)) expect(reach(id), id).toBeGreaterThanOrEqual(ATTACKS[id].close ? 0.9 : 1.3); });
});

describe('impact', () => {
  const hit = (attack: string, heavy: boolean): Impact => IMPACT[hitImpact({ type: 'hit', attacker: 1, target: 2, at: { x: 0, y: 0, z: 0 }, dirX: 0, dirZ: 1, damage: 1, heavy, attack }, false)];
  it('grows with the blow, and a parry outdoes a block', () => {
    const order = [hit('light1', false), hit('heavy', true), hit('riposte', true), hit('judgment', true)];
    for (let i = 1; i < order.length; i++) { expect(order[i].shake).toBeGreaterThan(order[i - 1].shake); expect(order[i].sparks!).toBeGreaterThan(order[i - 1].sparks!); }
    expect(IMPACT.parry.sparks).toBeGreaterThan(IMPACT.block.sparks * 3); expect(ATTACKS.heavy.hitstop).toBeGreaterThan(ATTACKS.light1.hitstop); expect(TIME.hold.parry).toBeGreaterThan(TIME.hold.block);
  });
});

describe('pausing', () => {
  it('ends slow motion but cannot be used to chain it', () => {
    const c = new TimeDilation(); expect(c.bend()).toBe(true); for (let i = 0; i < 12; i++) c.step(STEP); expect(c.world).toBeLessThan(0.3);
    c.settle(); expect(c.world).toBe(1); expect(c.scale).toBe(1); expect(c.bend()).toBe(false);
  });
});

describe('hit-stop', () => {
  it('lasts as long as it says, even inside slow motion', () => {
    const c = new TimeDilation(); c.freeze(0.1); c.play('finalBlow'); let real = 0, acc = 0;
    while (c.frozen && real < 2) { real += STEP; acc += c.real(STEP); while (acc >= STEP - 1e-9) { acc -= STEP; c.step(STEP); } }
    expect(real).toBeLessThan(0.14);
  });
});

describe('training ground', () => {
  it('keeps a still foe still, and makes a drilled one repeat its attack', async () => {
    const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND)), tr = new Training(sim), idle = { moveX: 0, moveZ: 0, sprint: false, walk: false, blockHeld: false, heavyHeld: false, lookYaw: Math.PI, pressed: {} };
    const foe = () => sim.actors.find((a) => a.brain)!, from = { ...foe().pos }; for (let i = 0; i < 180; i++) sim.step(idle);
    expect(Math.hypot(foe().pos.x - from.x, foe().pos.z - from.z)).toBeLessThan(0.05);
    tr.set({ drill: 'soldierHeavy' }); let seen = 0, was = ''; for (let i = 0; i < 900; i++) { sim.step(idle); const s = foe().state; if (s.name === 'attack' && was !== 'attack') { seen++; expect(s.attack!.id).toBe('soldierHeavy'); } was = s.name; } expect(seen).toBeGreaterThan(1);
    sim.dispose();
  });
});
