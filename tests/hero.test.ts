import { describe, expect, it } from 'vitest';
import { ATTACKS } from '../src/config/attacks';
import { ATTACK_CLIPS } from '../src/config/heroMotion';
import { PLAYER, TIME } from '../src/config/tuning';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { attackClipTime, hasBlade } from '../src/sim/heroMotion';
import { Simulation } from '../src/sim/simulation';
import { setState } from '../src/sim/state';
import { Training, trainingLevel } from '../src/sim/training';
import { emptyInput } from '../src/sim/types';
import { duel } from './duel';

const MOVES = Object.keys(ATTACK_CLIPS);
const swing = async (id: string, gap: number, side = 0) => {
  const d = await duel('soldier', gap), a = ATTACKS[id]; d.foe.hp = d.foe.maxHp = 9999; d.foe.maxPosture = 9999;
  if (side) { d.foe.pos.x = side; d.sim.physics.place(d.foe); }
  setState(d.sim.hero, 'attack', a.windup + a.active + a.recovery, { attack: a, charge: 0, otherId: d.foe.id });
  let at = -1; for (let i = 0; i < 90 && d.sim.hero.state.name === 'attack'; i++) { const t = d.sim.hero.state.t; d.run(1 / 60); if (at < 0 && d.saw('hit')) at = t; }
  return { ...d, at, into: at - a.windup };
};

describe('blade against body', () => {
  it('every one of Ade\'s attacks has a recorded blade path, and its strike meets the clip\'s strike', () => {
    for (const id of MOVES) { const a = ATTACKS[id], c = ATTACK_CLIPS[id]; expect(hasBlade(id), id).toBe(true); expect(attackClipTime(id, a, a.windup)).toBeCloseTo(c.hit, 5); expect(attackClipTime(id, a, a.windup + a.active)).toBeCloseTo(c.through, 5); }
  });
  it('lands every attack once, during the strike, from arm\'s length to a full step away', async () => {
    for (const id of MOVES) for (const gap of [0.8, 1.2, 1.6, 2.0]) {
      const r = await swing(id, gap);
      expect(r.saw('hit'), `${id} at ${gap} m`).toBe(1);
      expect(r.into, `${id} at ${gap} m`).toBeGreaterThanOrEqual(-0.02); expect(r.into, `${id} at ${gap} m`).toBeLessThanOrEqual(ATTACKS[id].active + 0.02);
    }
  }, 60000);
  it('cuts through the air when the target is out of reach or behind', async () => {
    for (const id of ['light1', 'heavy', 'riposte']) { expect((await swing(id, 6)).saw('hit'), id).toBe(0); }
    const d = await duel('soldier', 1.6); d.sim.hero.yaw = 0; const a = ATTACKS.light1;
    setState(d.sim.hero, 'attack', a.windup + a.active + a.recovery, { attack: a, charge: 0, dirZ: 0 }); d.run(0.6); expect(d.saw('hit')).toBe(0);
  });
  it('strikes two foes in one wide cut, once each', async () => {
    const at = (id: string, x: number) => ({ id, kind: 'soldier' as const, x, z: 0, yaw: 0, behaviour: 'idle' as const });
    const sim = await Simulation.create({ ...FALLEN_HOMELAND, spawns: [at('a', -0.55), at('b', 0.55)], triggers: [], structures: [] });
    for (const e of sim.actors) if (e.brain) e.brain.shieldRest = 1e9;
    const h = sim.hero; h.pos = { x: 0, y: 0.3, z: 1.35 }; h.yaw = Math.PI; sim.physics.place(h); sim.step(emptyInput());
    const a = ATTACKS.heavyBranch; setState(h, 'attack', a.windup + a.active + a.recovery, { attack: a, charge: 0 });
    const hit: number[] = []; for (let i = 0; i < 70; i++) { sim.step(emptyInput()); for (const e of sim.drain()) if (e.type === 'hit') hit.push(e.target); }
    expect(hit.length).toBe(2); expect(new Set(hit).size).toBe(2);
  });
});

describe('answers', () => {
  it('a parry opens a riposte, and it flows on into the chain', async () => {
    const { sim, attack, run, events } = await duel('soldier');
    attack('soldierSlash'); run(0.6); run(0.2, { pressed: { block: true }, blockHeld: true }); run(0.6, { pressed: { light: true } }); run(0.5, { pressed: { light: true } });
    expect(events.flatMap((e) => (e.type === 'swing' && e.actor === sim.hero.id ? [e.attack] : []))).toEqual(['riposte', 'light3']);
  });
  it('a perfect dodge slows the enemy, not Ade, and opens the counter', async () => {
    const { sim, foe, attack, run, saw, events } = await duel('soldier', 1.5);
    attack('soldierSlash'); run(0.58); run(0.22, { pressed: { dodge: true }, moveX: 1 });
    expect(saw('perfectDodge')).toBe(1); expect(sim.clock.world).toBeLessThan(0.3); expect(sim.timeScale).toBe(1);
    const t = foe.state.t, s = sim.hero.state.t; run(0.1); expect(foe.state.t - t).toBeLessThan(0.04); expect(sim.hero.state.t - s).toBeCloseTo(0.1, 2);
    run(0.1, { pressed: { light: true } }); run(0.3); expect(events.some((e) => e.type === 'swing' && e.attack === 'counter')).toBe(true);
    run(TIME.bend.time); expect(sim.clock.world).toBe(1);
  });
  it('slow motion cannot be chained, but the dodge still counts', async () => {
    const { sim, foe, attack, run, events } = await duel('soldier', 1.5);
    for (let i = 0; i < 2; i++) { setState(sim.hero, 'move'); sim.player.stamina = 100; foe.pos = { ...sim.hero.pos, z: sim.hero.pos.z - 1.5 }; foe.yaw = 0; sim.physics.place(foe); attack('soldierSlash'); run(0.58); run(0.22, { pressed: { dodge: true }, moveX: 1 }); run(1.1); }
    expect(events.flatMap((e) => (e.type === 'perfectDodge' ? [e.slowed] : []))).toEqual([true, false]);
  });
  it('time returns to normal on death and on return', async () => {
    const { sim } = await duel('soldier'); sim.clock.bend(); sim.killPlayer(); expect(sim.clock.world).toBe(1);
    sim.clock.bend(); sim.clock.play('finalBlow'); sim.respawn(); expect(sim.clock.world).toBe(1); expect(sim.timeScale).toBe(1);
  });
  it('a heavy held to the full becomes the leaping judgment', async () => {
    const { run, events } = await duel('brute', 2.2); run(2, { pressed: { heavy: true }, heavyHeld: true });
    expect(events.flatMap((e) => (e.type === 'swing' ? [e.attack] : []))).toEqual(['judgment']);
  });
  it('a heavy blow beats a raised guard open', async () => {
    const { foe, run, saw } = await duel('guardian'); foe.brain!.guardStreak = 1; foe.sinceHurt = 0; run(0.75, { pressed: { heavy: true } });
    expect(saw('guardBreak')).toBe(1); expect(['recoil', 'broken']).toContain(foe.state.name);
  });
});

describe('body', () => {
  it('is thrown down, rises, and stands again', async () => {
    const { sim, attack, run } = await duel('brute', 2.2); attack('bruteSlam'); run(ATTACKS.bruteSlam.windup + 0.2); expect(sim.hero.state.name).toBe('knockdown');
    run(PLAYER.hurt.knockdown); expect(sim.hero.state.name).toBe('arise'); run(PLAYER.hurt.arise); expect(sim.hero.state.name).toBe('move');
  });
  it('jumps, clears about a metre and lands', async () => {
    const { sim, run, saw } = await duel('soldier', 9); run(0.5); const y = sim.hero.pos.y; let top = 0;
    run(1 / 60, { pressed: { jump: true } }); for (let i = 0; i < 60; i++) { run(1 / 60); top = Math.max(top, sim.hero.pos.y - y); }
    expect(top).toBeGreaterThan(0.7); expect(top).toBeLessThan(1.1); expect(saw('land')).toBe(1); expect(sim.hero.state.name).toBe('move'); expect(sim.hero.pos.y).toBeCloseTo(y, 1);
  });
  it('powers stay locked in the story and work once unlocked', async () => {
    const { sim, run, events } = await duel('soldier', 9); run(0.1, { pressed: { ability: true } }); expect(sim.hero.state.name).toBe('move');
    sim.abilities.unlocked.add('ancestralAwakening'); run(1.2, { pressed: { ability: true } }); expect(sim.abilities.active('ancestralAwakening')).toBe(true); run(10);
    expect(events.flatMap((e) => (e.type === 'ability' ? [e.phase] : []))).toEqual(['start', 'peak', 'end']);
  });
});

describe('training ground', () => {
  it('repeats an attack, keeps Ade alive, and replaces fallen foes', async () => {
    const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND)), tr = new Training(sim);
    tr.set({ drill: 'soldierSlash' }); let told = 0; for (let i = 0; i < 60 * 20; i++) { sim.step(emptyInput()); told += sim.drain().filter((e) => e.type === 'telegraph').length; }
    expect(told).toBeGreaterThan(3); expect(sim.hero.state.name).not.toBe('dead');
    tr.set({ kind: 'brute', count: 2, drill: 'still' }); expect(sim.actors.filter((a) => a.brain?.def.kind === 'brute').length).toBe(2);
    tr.knockDown(); expect(sim.hero.state.name).toBe('knockdown');
    for (const e of sim.actors.filter((a) => a.brain)) sim.killEnemy(e, sim.hero); for (let i = 0; i < 260; i++) sim.step(emptyInput());
    expect(sim.actors.filter((a) => a.brain && a.state.name !== 'dead').length).toBe(2);
  });
});
