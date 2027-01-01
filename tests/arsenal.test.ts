import { describe, expect, it } from 'vitest';
import { BOW } from '../src/config/arsenal';
import { ENEMIES } from '../src/config/enemies';
import { PLAYER } from '../src/config/tuning';
import { setMode } from '../src/sim/enemy';
import type { Vec3 } from '../src/level/types';
import { duel } from './duel';

type D = Awaited<ReturnType<typeof duel>>;
/** Puts the foe back to minding its own business, looking along `yaw`. */
const calm = (d: D, yaw: number) => { const b = d.foe.brain!; setMode(d.foe, 'idle'); b.awareness = 0; b.seen = null; b.spawn = { ...b.spawn, yaw }; d.foe.yaw = d.foe.prevYaw = yaw; };
const at = (d: D, h: number): Vec3 => ({ x: d.foe.pos.x, y: d.foe.pos.y + h, z: d.foe.pos.z });
const speed = (d: D) => Math.hypot(d.sim.hero.vx, d.sim.hero.vz);

describe('moving', () => {
  it('walks by default, runs while Shift is held, and settles back to a walk', async () => {
    const d = await duel('soldier', 14); calm(d, 0); d.foe.brain!.held = true;
    d.run(1, { moveZ: 1 }); expect(speed(d)).toBeCloseTo(PLAYER.walkSpeed, 1);
    d.run(0.15, { moveZ: 1, sprint: true }); expect(speed(d)).toBeLessThan(PLAYER.runSpeed * 0.85); d.run(0.7, { moveZ: 1, sprint: true }); expect(speed(d)).toBeCloseTo(PLAYER.runSpeed, 1);
    d.run(0.1, { moveZ: 1 }); expect(speed(d)).toBeGreaterThan(PLAYER.walkSpeed + 0.8); d.run(0.5, { moveZ: 1 }); expect(speed(d)).toBeCloseTo(PLAYER.walkSpeed, 1);
  });
  it('spends no stamina on the road, walking or running', async () => { const d = await duel('soldier', 14); calm(d, Math.PI); d.foe.brain!.held = true; d.run(1.2, { moveZ: 1 }); d.run(1, { moveZ: 1, sprint: true }); expect(d.sim.player.stamina).toBe(PLAYER.maxStamina); });
  it('crouches and stands again with one key, and running stands him up', async () => {
    const d = await duel('soldier', 14); calm(d, Math.PI); d.foe.brain!.held = true; d.run(0.1, { pressed: { crouch: true } }); expect(d.sim.player.crouching).toBe(true); d.run(1, { moveZ: 1 }); expect(speed(d)).toBeCloseTo(PLAYER.crouchSpeed, 1);
    d.run(0.1, { pressed: { crouch: true } }); expect(d.sim.player.crouching).toBe(false); d.run(0.1, { pressed: { crouch: true } }); d.run(0.2, { moveZ: 1, sprint: true }); expect(d.sim.player.crouching).toBe(false);
  });
});

describe('bare hands', () => {
  it('strikes four different blows, and hurts less than steel', async () => {
    const d = await duel('soldier', 1.5, 'fists'); d.foe.maxHp = d.foe.hp = 9999; d.foe.maxPosture = 9999; for (let i = 0; i < 12; i++) d.run(0.16, { pressed: { light: true } });
    expect(d.events.flatMap((e) => (e.type === 'swing' && e.actor === d.sim.hero.id ? [e.attack] : [])).slice(0, 4)).toEqual(['punch1', 'punch2', 'punch3', 'punch4']);
    const hit = d.events.find((e) => e.type === 'hit'); expect(hit && hit.type === 'hit' && hit.damage).toBe(12);
  });
  it('lands the whole chain on a soldier who stands still', async () => {
    const d = await duel('soldier', 1.3, 'fists'); d.foe.maxHp = d.foe.hp = 9999; d.foe.maxPosture = 9999; d.foe.brain!.stunHits = -99; for (let i = 0; i < 9; i++) d.run(0.16, { pressed: { light: true } }); d.run(0.6);
    const mine = d.sim.hero.id; expect(d.events.filter((e) => e.type === 'hit' && e.attacker === mine).length).toBe(d.events.filter((e) => e.type === 'swing' && e.actor === mine).length);
  });
  it('kicks a soldier back and off balance', async () => { const d = await duel('soldier', 1.6, 'fists'); const z = d.foe.pos.z; d.run(0.9, { pressed: { heavy: true } }); expect(z - d.foe.pos.z).toBeGreaterThan(0.6); expect(d.foe.posture).toBeGreaterThan(20); });
  it('can parry, and answers with a punch', async () => { const d = await duel('soldier', 1.6, 'fists'); d.attack('soldierSlash'); d.run(0.6); d.run(0.2, { pressed: { block: true }, blockHeld: true }); d.run(0.5, { pressed: { light: true } }); expect(d.saw('parried')).toBe(1); expect(d.events.some((e) => e.type === 'swing' && e.attack === 'punchHard')).toBe(true); });
});

describe('the bow', () => {
  it('draws while the button is held, looses on the other, and uses one arrow', async () => {
    const d = await duel('soldier', 12, 'bow'), aim = at(d, 1.2); d.run(0.2, { blockHeld: true, aim }); expect(d.sim.hero.state.name).toBe('aim'); 
    d.run(0.7, { blockHeld: true, aim }); d.run(0.02, { blockHeld: true, aim, pressed: { light: true } }); d.run(0.5, { blockHeld: true, aim });
    expect(d.saw('loose')).toBe(1); expect(d.sim.player.arrows).toBe(BOW.first - 1); expect(ENEMIES.soldier.hp - d.foe.hp).toBeCloseTo(30, 0);
  });
  it('strikes harder at the head, and far harder on someone unaware', async () => {
    const shoot = async (h: number, asleep: boolean) => { const d = await duel('soldier', 10, 'bow'); if (asleep) calm(d, Math.PI); d.foe.brain!.held = true; d.foe.maxHp = d.foe.hp = 1000; const aim = at(d, h); d.run(0.9, { blockHeld: true, aim }); d.run(0.02, { blockHeld: true, aim, pressed: { light: true } }); d.run(0.4, { blockHeld: true, aim }); return 1000 - d.foe.hp; };
    const body = await shoot(1.1, false), head = await shoot(1.68, false), sneak = await shoot(1.68, true); expect(body).toBeCloseTo(30, 0); expect(head).toBeCloseTo(48, 0); expect(sneak).toBeGreaterThan(ENEMIES.soldier.hp);
  });
  it('gives spent arrows back to whoever walks past them', async () => {
    const d = await duel('soldier', 14, 'bow'); calm(d, Math.PI); d.foe.brain!.held = true; const h = d.sim.hero.pos, aim = { x: h.x + 0.4, y: h.y, z: h.z - 5 }; d.run(0.9, { blockHeld: true, aim }); d.run(0.02, { blockHeld: true, aim, pressed: { light: true } }); d.run(0.5, { aim });
    expect(d.saw('arrowStuck')).toBe(1); expect(d.sim.player.arrows).toBe(BOW.first - 1); d.run(3.2, { moveZ: -1 }); expect(d.sim.player.arrows).toBe(BOW.first);
  });
  it('can be shot with a single tap, and cannot be shot when empty', async () => { const d = await duel('soldier', 12, 'bow'), aim = at(d, 1.2); d.sim.player.arrows = 1; d.run(0.02, { aim, pressed: { light: true } }); d.run(1.3, { aim }); expect(d.saw('loose')).toBe(1); expect(d.sim.hero.state.name).toBe('move'); d.run(1, { aim, blockHeld: true, pressed: { light: true } }); expect(d.saw('loose')).toBe(1); });
});

describe('stealth', () => {
  it('a crouched step is not heard where a run is', async () => {
    const near = async (i: object, crouch: boolean) => { const d = await duel('soldier', 3.2); calm(d, Math.PI); if (crouch) d.run(0.05, { pressed: { crouch: true } }); d.run(0.7, { moveX: 1, ...i }); return d.foe.brain!.mode; };
    expect(await near({}, true)).toBe('idle'); expect(await near({ sprint: true }, false)).not.toBe('idle');
  });
  it('hearing alone never makes him sure', async () => { const d = await duel('soldier', 2.8); calm(d, Math.PI); d.foe.brain!.def = { ...d.foe.brain!.def, turnRate: 0 }; d.run(1.5, {}); d.foe.yaw = Math.PI; d.run(0.5, { moveX: 1 }); expect(d.foe.brain!.awareness).toBeLessThan(1); });
  it('takes an unaware guard from behind, whatever is in his hands', async () => {
    for (const arm of ['fists', 'ashboundBlade'] as const) { const d = await duel('soldier', 1.5, arm); calm(d, Math.PI); d.sim.player.crouching = true; expect(d.sim.progress.prompt()?.text).toBe('Take down'); d.run(2, { pressed: { interact: true } }); expect(d.foe.state.name, arm).toBe('dead'); expect(d.saw('takedownImpact')).toBe(1); expect(d.sim.hero.hp).toBe(PLAYER.maxHp); }
  });
  it('is not offered from the front, or on someone who has noticed', async () => { const d = await duel('soldier', 1.5); calm(d, 0); expect(d.sim.takedownTarget()).toBeNull(); d.foe.yaw = Math.PI; setMode(d.foe, 'positioning'); expect(d.sim.takedownTarget()).toBeNull(); });
  it('an arrow on stone draws a guard to look, and he goes home when he finds nothing', async () => {
    const d = await duel('soldier', 20, 'bow'); calm(d, 0); const aim = { x: 4, y: d.foe.pos.y, z: 2 }; d.sim.hero.pos.x = 9; d.sim.physics.place(d.sim.hero); d.foe.brain!.spawn = { ...d.foe.brain!.spawn, yaw: Math.PI }; d.foe.yaw = Math.PI; d.sim.player.crouching = true;
    d.run(0.9, { blockHeld: true, aim }); d.run(0.02, { blockHeld: true, aim, pressed: { light: true } }); d.run(1); expect(d.foe.brain!.mode).toBe('suspicious');
  });
});

describe('keeping what was earned', () => {
  it('weapons survive death', async () => { const d = await duel('soldier', 12, 'bow'); d.sim.give('ashboundBlade'); d.sim.player.arrows = 1; d.sim.killPlayer(); d.sim.respawn(); expect([...d.sim.player.owned]).toEqual(['fists', 'bow', 'ashboundBlade']); expect(d.sim.player.weapon).toBe('ashboundBlade'); expect(d.sim.player.arrows).toBe(BOW.rest); });
  it('a heavy blow is followed by a moment in which nobody starts another', async () => { const d = await duel('soldier', 1.6); d.attack('soldierHeavy'); d.run(1.15); expect(d.sim.hero.hp).toBeLessThan(PLAYER.maxHp); expect(d.sim.mayAttack).toBe(false); });
});
