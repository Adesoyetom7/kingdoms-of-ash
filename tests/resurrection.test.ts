import { describe, expect, it } from 'vitest';
import { ARSENAL } from '../src/config/arsenal';
import { ATTACKS } from '../src/config/attacks';
import { ENEMIES, RESURRECTION as R } from '../src/config/enemies';
import { PLAYER } from '../src/config/tuning';
import { strike } from '../src/sim/combat';
import { risen } from '../src/sim/enemy';
import { duel } from './duel';

const MAX = ENEMIES.general.hp, rises = (d: Awaited<ReturnType<typeof duel>>) => d.events.filter((e) => e.type === 'resurrect' && e.part === 'falls').length;
const toEdge = async (hp: number, gap = 2) => { const d = await duel('general', gap); d.foe.hp = hp; d.foe.brain!.phase = 1; d.foe.brain!.def = { ...d.foe.brain!.def, guard: undefined }; return d; };
const hit = (d: Awaited<ReturnType<typeof duel>>, damage: number) => { strike(d.sim, d.sim.hero, d.foe, { ...ATTACKS.light1, reaction: 'heavy', damage, posture: 0 }); d.run(1 / 60); };

describe('the Resurrection of the Hollow', () => {
  it('comes at the share of health that is set, gives back what is set, and makes his posture whole', async () => {
    const d = await toEdge(MAX * R.at + 30); d.foe.posture = 200; hit(d, 5); expect(rises(d)).toBe(0); d.foe.state.name = 'move'; hit(d, 400);
    expect(rises(d)).toBe(1); expect(d.foe.state.name).toBe('phaseShift'); expect(d.foe.hp).toBeCloseTo(MAX * R.at, 0); d.run(R.time + 0.1);
    expect(d.foe.hp).toBeCloseTo(MAX * R.to, 0); expect(d.foe.posture).toBe(0); expect(risen(d.foe.brain!)).toBe(true); expect(d.events.some((e) => e.type === 'say' && e.lines === 'generalRises')).toBe(true);
  });
  it('cannot be passed over by Ancestral Wrath, by one enormous blow, or by a finishing blow', async () => {
    const d = await toEdge(MAX * R.at + 50, 3); d.sim.progress.bless(); d.run(0.1); d.run(1, { pressed: { ability: true } }); expect(rises(d)).toBe(1); expect(d.foe.hp).toBeGreaterThanOrEqual(MAX * R.at);
    const big = await toEdge(MAX); big.foe.brain!.phase = 0; hit(big, 5000); expect(rises(big)).toBe(1); big.run(R.time + 0.1); expect(big.foe.hp).toBeCloseTo(MAX * R.to, 0);
    const k = await toEdge(MAX * R.at + 60, 1.6); k.foe.posture = k.foe.maxPosture - 1; strike(k.sim, k.sim.hero, k.foe, { ...ATTACKS.light1, damage: 1, posture: 50 }); k.run(0.4); expect(k.foe.state.name).toBe('broken'); k.run(3.2, { pressed: { interact: true } }); expect(rises(k)).toBe(1); expect(k.sim.actors.includes(k.foe) && k.foe.state.name !== 'dead').toBe(true);
  });
  it('happens once: brought down to the same share again, he does not get up again', async () => {
    const d = await toEdge(MAX * R.at + 5); hit(d, 50); d.run(R.time + 0.1); d.foe.hp = MAX * R.at + 5; for (let i = 0; i < 6; i++) { d.foe.state.name = 'move'; d.foe.brain!.shieldRest = 1e9; hit(d, 20); d.run(0.3); } expect(rises(d)).toBe(1); expect(d.foe.hp).toBeLessThan(MAX * R.at);
  });
  it('hurts nobody while it lasts, and cannot be hurt', async () => {
    const d = await toEdge(MAX * R.at + 5, 1.6); hit(d, 50); const hp = d.sim.hero.hp; for (let i = 0; i < 20; i++) { d.run(R.time / 21, { pressed: { light: true } }); expect(d.foe.hp).toBeGreaterThanOrEqual(MAX * R.at - 0.01); } expect(d.sim.hero.hp).toBe(hp);
  });
  it('makes his blows quicker by what is set, all of each blow alike, and never too quick to answer', async () => {
    const d = await toEdge(MAX * R.at + 5); hit(d, 50); d.run(R.time + 0.1); const b = d.foe.brain!; b.nextAttack = 'genWake'; b.cooldown = 0; for (let i = 0; i < 240 && d.foe.state.attack?.id !== 'genWake'; i++) { b.nextAttack = 'genWake'; b.cooldown = 0; d.run(1 / 60); }
    const a = d.foe.state.attack!; expect(a.id).toBe('genWake'); expect(ATTACKS.genWake.windup / a.windup).toBeCloseTo(R.attackSpeed); expect(ATTACKS.genWake.recovery / a.recovery).toBeCloseTo(R.attackSpeed);
    for (const s of ENEMIES.general.stages!.slice(1)) for (const { id } of s.attacks) for (let x: string | undefined = id; x; x = ATTACKS[x].chain) expect(ATTACKS[x].windup / R.attackSpeed, x).toBeGreaterThan(0.44);
  });
  it('turns aside what is set of an ordinary blow, and nothing of Wrath', async () => {
    const d = await toEdge(MAX * R.at + 5, 3); hit(d, 50); d.run(R.time + 0.1); d.foe.state.name = 'move'; let hp = d.foe.hp; hit(d, 100); expect(hp - d.foe.hp).toBeCloseTo(100 * ARSENAL.oathkeeper.damage * (1 - ENEMIES.general.plate!) * (1 - R.resist), 1);
    d.sim.progress.bless(); d.run(0.1); d.foe.hp = 600; hp = 600; d.sim.hero.pos = { ...d.foe.pos, z: d.foe.pos.z + 3 }; d.sim.physics.place(d.sim.hero); d.run(1, { pressed: { ability: true } }); expect(hp - d.foe.hp).toBe(120);
  });
  it('can be parried out of the new string, whose last blow is red and leaves him open longest', async () => {
    const d = await duel('general', 2.4); d.attack('genWake'); d.run(ATTACKS.genWake.windup - 0.1); d.run(0.3, { pressed: { block: true }, blockHeld: true }); expect(d.saw('parried')).toBe(1); expect(d.foe.state.name).toBe('recoil');
    expect(ATTACKS.genWake3.blockable).toBe(false); expect(ATTACKS.genWake3.recovery / R.attackSpeed).toBeGreaterThan(1.4);
  });
  it('is undone when the fight begins again', async () => {
    const d = await toEdge(MAX * R.at + 5); hit(d, 50); d.run(1); d.sim.hero.hp = 0; d.sim.hero.state.name = 'dead'; d.run(2); d.sim.respawn(); const f = d.sim.actors.find((a) => a.brain)!; expect(f.brain!.phase).toBe(0); expect(!!f.brain!.due).toBe(false); expect(f.hp).toBe(MAX); expect(risen(f.brain!)).toBe(false); expect(PLAYER.maxHp).toBe(250);
  });
});
