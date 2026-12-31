import { describe, expect, it } from 'vitest';
import { ATTACKS } from '../src/config/attacks';
import { ENEMIES } from '../src/config/enemies';
import { PLAYER } from '../src/config/tuning';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { Simulation } from '../src/sim/simulation';
import { setState } from '../src/sim/state';
import { emptyInput, type Actor, type InputFrame, type SimEvent } from '../src/sim/types';

/** One enemy facing Ade on open ground, with its AI quiet unless a test starts an attack. */
async function duel(kind: 'soldier' | 'brute' | 'guardian', gap = 1.8) {
  const spawn = { id: 'dummy', kind, x: 0, z: 0, yaw: 0, behaviour: 'idle' as const };
  const sim = await Simulation.create({ ...FALLEN_HOMELAND, spawns: [spawn], triggers: [], structures: [] });
  const foe = sim.actors.find((a) => a.brain)!;
  for (const [a, z] of [[sim.hero, gap], [foe, 0]] as [Actor, number][]) { a.pos = { x: 0, y: a.pos.y, z }; a.pos.y = 0.3; sim.physics.place(a); }
  sim.hero.yaw = Math.PI; foe.yaw = 0;
  foe.brain!.mode = 'combat'; foe.brain!.cooldown = 1e9;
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

describe('player offence', () => {
  it('chains four different light attacks from buffered presses', async () => {
    const { run, events } = await duel('guardian', 12);
    for (let i = 0; i < 14; i++) run(0.16, { pressed: { light: true } });
    const swings = events.flatMap((e) => (e.type === 'swing' ? [e.attack] : []));
    expect(swings.slice(0, 4)).toEqual(['light1', 'light2', 'light3', 'light4']);
  });
  it('turns a heavy input into the wide branch after two lights', async () => {
    const { run, events } = await duel('soldier', 12);
    run(0.42, { pressed: { light: true } }); run(0.42, { pressed: { light: true } }); run(0.8, { pressed: { heavy: true } });
    expect(events.flatMap((e) => (e.type === 'swing' ? [e.attack] : []))).toEqual(['light1', 'light2', 'heavyBranch']);
  });
  it('charging a heavy hits harder than tapping it', async () => {
    const tap = await duel('brute'); tap.run(1.4, { pressed: { heavy: true } });
    const held = await duel('brute'); held.run(1.9, { pressed: { heavy: true }, heavyHeld: true });
    expect(tap.foe.hp).toBeLessThan(tap.foe.maxHp);
    expect(held.foe.hp).toBeLessThan(tap.foe.hp - 5);
  });
  it('staggers a soldier but not a committed brute', async () => {
    const s = await duel('soldier'); s.run(0.4, { pressed: { light: true } });
    expect(s.foe.state.name).toBe('hit');
    const b = await duel('brute'); b.attack('bruteSweep'); b.run(0.4, { pressed: { light: true } });
    expect(b.foe.hp).toBeLessThan(b.foe.maxHp);
    expect(b.foe.state.name).toBe('attack');
  });
  it('stops stagger-lock: a mashed soldier hardens and can act again', async () => {
    const { sim, foe, run } = await duel('soldier');
    foe.hp = foe.maxHp = 9999; foe.maxPosture = 9999;
    let hardened = false;
    for (let i = 0; i < 40; i++) { run(0.12, { pressed: { light: true } }); hardened ||= foe.brain!.hardened > 0; sim.player.stamina = 100; }
    expect(hardened).toBe(true);
  });
  it('the Guardian turns aside a mashed attack and counters', async () => {
    const { foe, run, saw, events } = await duel('guardian');
    foe.brain!.guardStreak = 1; foe.sinceHurt = 0;
    run(1.2, { pressed: { light: true } });
    expect(saw('blocked')).toBe(1);
    expect(events.some((e) => e.type === 'swing' && e.attack === 'eliteCounter')).toBe(true);
  });
});

describe('player defence', () => {
  it('takes damage and a hit reaction when it does nothing', async () => {
    const { sim, attack, run } = await duel('soldier'); attack('soldierSlash'); run(0.75);
    expect(sim.hero.hp).toBe(PLAYER.maxHp - ATTACKS.soldierSlash.damage);
    expect(sim.hero.state.name).toBe('hit');
  });
  it('holding block spends stamina, not health', async () => {
    const { sim, attack, run, saw } = await duel('soldier');
    run(0.5, { pressed: { block: true }, blockHeld: true }); attack('soldierSlash'); run(0.75, { blockHeld: true });
    expect(saw('blocked')).toBe(1); expect(sim.hero.hp).toBe(PLAYER.maxHp); expect(sim.player.stamina).toBeLessThan(90);
  });
  it('a timed block parries: posture damage, recoil and a riposte window', async () => {
    const { sim, foe, attack, run, saw } = await duel('soldier');
    attack('soldierSlash'); run(0.55); run(0.2, { pressed: { block: true }, blockHeld: true });
    expect(saw('parried')).toBe(1); expect(foe.posture).toBe(PLAYER.parry.postureDamage);
    expect(foe.state.name).toBe('recoil'); expect(sim.player.riposte).toBeGreaterThan(0);
  });
  it('an early tap is only a block, and spamming shrinks the window', async () => {
    const { attack, run, saw } = await duel('soldier');
    attack('soldierSlash');
    run(0.2, { pressed: { block: true }, blockHeld: true }); run(0.24, { pressed: { block: true }, blockHeld: true }); run(0.3, { blockHeld: true });
    expect(saw('parried')).toBe(0); expect(saw('blocked')).toBe(1);
  });
  it('perilous attacks go through a guard', async () => {
    const { sim, attack, run } = await duel('brute', 2.2);
    run(0.3, { pressed: { block: true }, blockHeld: true }); attack('bruteSlam'); run(1.36, { blockHeld: true });
    expect(sim.hero.hp).toBe(PLAYER.maxHp - ATTACKS.bruteSlam.damage); expect(sim.hero.state.name).toBe('knockdown');
  });
  it('a late dodge avoids a perilous attack and grants focus', async () => {
    const { sim, attack, run, saw } = await duel('brute', 2.2);
    attack('bruteSlam'); run(1.1); run(0.3, { pressed: { dodge: true }, moveX: 1 });
    expect(sim.hero.hp).toBe(PLAYER.maxHp); expect(saw('perfectDodge')).toBe(1); expect(sim.player.focus).toBeGreaterThan(0);
  });
  it('a drained guard breaks', async () => {
    const { sim, attack, run, saw } = await duel('soldier');
    run(0.5, { pressed: { block: true }, blockHeld: true }); sim.player.stamina = 5; sim.player.staminaDelay = 9; attack('soldierSlash'); run(0.8, { blockHeld: true });
    expect(saw('guardBreak')).toBe(1); expect(sim.hero.state.name).toBe('guardBreak');
  });
});

describe('posture and execution', () => {
  it('full posture opens an enemy to an execution that kills a soldier', async () => {
    const { foe, run, saw } = await duel('soldier');
    foe.posture = foe.maxPosture - 1;
    run(0.6, { pressed: { light: true } });
    expect(foe.state.name).toBe('broken'); expect(saw('postureBreak')).toBe(1);
    run(0.2, { pressed: { interact: true } });
    expect(foe.state.name).toBe('executed');
    run(2.5);
    expect(saw('executeImpact')).toBe(1); expect(foe.state.name).toBe('dead');
  });
  it('a broken enemy recovers if left alone', async () => {
    const { sim, foe, run } = await duel('soldier');
    foe.posture = foe.maxPosture - 1; run(0.5, { pressed: { light: true } });
    sim.hero.pos.z = 9; sim.physics.place(sim.hero);
    run(ENEMIES.soldier.brokenTime + 1);
    expect(foe.state.name).not.toBe('broken'); expect(foe.posture).toBeLessThan(foe.maxPosture);
  });
  it('the Guardian needs two executions, and the second ends the slice', async () => {
    const { foe, run, saw, sim } = await duel('guardian');
    foe.brain!.guardStreak = 0; foe.brain!.def = { ...foe.brain!.def, guard: undefined };
    foe.hp = 1; run(0.5, { pressed: { light: true } });
    expect(foe.state.name).toBe('broken');
    run(0.1, { pressed: { interact: true } }); run(5);
    expect(foe.brain!.phase).toBe(1); expect(foe.maxHp).toBe(ENEMIES.guardian.phases![0].hp); expect(foe.state.name).not.toBe('phaseShift');
    setState(foe, 'move'); setState(sim.hero, 'move'); foe.brain!.cooldown = 1e9; foe.brain!.hasToken = false; foe.hp = 1; foe.pos = { ...sim.hero.pos, z: sim.hero.pos.z - 1.6 }; sim.physics.place(foe); sim.hero.yaw = Math.PI;
    run(0.6, { pressed: { light: true } }); run(0.1, { pressed: { interact: true } }); run(13);
    expect(foe.state.name).toBe('dead'); expect(saw('victory')).toBe(1);
  });
});

describe('group fights', () => {
  it('never lets two enemies attack at the same time', async () => {
    const at = (id: string, x: number) => ({ id, kind: 'soldier' as const, x, z: 0, yaw: 0, behaviour: 'idle' as const });
    const sim = await Simulation.create({ ...FALLEN_HOMELAND, spawns: [at('a', -2), at('b', 0), at('c', 2)], triggers: [], structures: [] });
    sim.hero.maxHp = sim.hero.hp = 1e6;
    let most = 0, attacks = 0;
    for (let i = 0; i < 60 * 30; i++) {
      sim.step(emptyInput());
      most = Math.max(most, sim.actors.filter((a) => a.brain && a.state.name === 'attack').length);
      attacks += sim.drain().filter((e) => e.type === 'telegraph').length;
    }
    expect(most).toBe(1); expect(attacks).toBeGreaterThan(5);
  });
});
