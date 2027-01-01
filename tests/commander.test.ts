import { describe, expect, it } from 'vitest';
import { ATTACKS } from '../src/config/attacks';
import { ENEMIES } from '../src/config/enemies';
import { PLAYER } from '../src/config/tuning';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { alive } from '../src/sim/combat';
import { rng } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';
import { duel } from './duel';

const C = ENEMIES.commander, ids = [...new Set([...C.attacks, ...C.stages![0].attacks].map((a) => a.id).concat('cmdString2', 'cmdString3', 'cmdAnswer'))];
const lost = (d: Awaited<ReturnType<typeof duel>>) => d.events.flatMap((e) => (e.type === 'hit' && e.target === d.sim.hero.id ? [e.damage] : []));

describe('the Ashbound Commander', () => {
  it('has the health, posture, damage and timing that were asked for', () => {
    expect([C.hp, C.posture, PLAYER.maxHp]).toEqual([280, 100, 250]); const net = (id: string) => ATTACKS[id].damage * (1 - PLAYER.armour);
    for (const id of ['cmdString', 'cmdString2', 'cmdString3']) expect(net(id), id).toBeCloseTo(8);
    for (const id of ['cmdCut', 'cmdKick', 'cmdAnswer']) { expect(net(id), id).toBeGreaterThanOrEqual(10); expect(net(id), id).toBeLessThanOrEqual(14); }
    for (const id of ['cmdJudgment', 'cmdRise']) { const a = ATTACKS[id]; expect(net(id), id).toBeCloseTo(22); expect(a.windup).toBeGreaterThanOrEqual(0.6); expect(a.windup).toBeLessThanOrEqual(0.9); expect(a.recovery).toBeGreaterThanOrEqual(1.5); expect(a.recovery).toBeLessThanOrEqual(2); }
  });
  it('every swing costs Ade health once at most, and a whole string a tenth of it', async () => {
    for (const id of ids.filter((i) => !/^cmdString/.test(i))) { const d = await duel('commander', 1.5, 'ashboundBlade'); d.attack(id); d.run(3); expect(lost(d), id).toHaveLength(1); d.sim.dispose(); }
    const d = await duel('commander', 1.5, 'ashboundBlade'); d.attack('cmdString'); d.run(5); expect(lost(d).length).toBeGreaterThan(0); expect(lost(d).length).toBeLessThanOrEqual(3); expect(lost(d).reduce((n, x) => n + x, 0)).toBeLessThanOrEqual(PLAYER.maxHp * 0.1); d.sim.dispose();
  });
  it('the second blow of a string can be blocked or dodged after the first has landed', async () => {
    const hit = async (i: object) => { const d = await duel('commander', 1.5, 'ashboundBlade'); d.attack('cmdString'); for (let k = 0; k < 120 && !lost(d).length; k++) d.run(1 / 60); expect(lost(d)).toHaveLength(1); d.run(0.3); for (let k = 0; k < 60; k++) d.run(1 / 60, k === 0 ? i : { blockHeld: 'blockHeld' in i }); const n = lost(d).length, b = d.saw('blocked') + d.saw('parried'); d.sim.dispose(); return [n, b]; };
    const [n, stopped] = await hit({ blockHeld: true, pressed: { block: true } }); expect(n).toBe(1); expect(stopped).toBeGreaterThan(0); expect((await hit({ pressed: { dodge: true } }))[0]).toBe(1);
  });
  it('a blow while he winds up stops an ordinary attack, but not a red one', async () => {
    const stopped = async (id: string, key: 'light' | 'heavy') => { const d = await duel('commander', 1.5, 'ashboundBlade'); d.attack(id); d.run(0.55, { pressed: { [key]: true } }); const s = d.foe.state.name; d.sim.dispose(); return s === 'hit' || s === 'broken'; };
    expect(await stopped('cmdRise', 'heavy')).toBe(true); expect(await stopped('cmdCut', 'light')).toBe(true); expect(await stopped('cmdJudgment', 'heavy')).toBe(false);
  });
  it('a parry ends his string', async () => { const d = await duel('commander', 1.5, 'ashboundBlade'); d.attack('cmdString'); d.run(0.56); d.run(0.5, { pressed: { block: true }, blockHeld: true }); expect(d.saw('parried')).toBe(1); expect(['recoil', 'broken']).toContain(d.foe.state.name); expect(d.foe.posture).toBeGreaterThan(25); d.sim.dispose(); });
  it('he and his guards never bring blows down together, and a player who only attacks still wins', async () => {
    for (const seed of [1, 2, 3, 4]) {
      const sim = await Simulation.create({ ...L, loadout: ['bow', 'ashboundBlade'], triggers: [], objectives: [] }, seed), e = sim.foe('commander')!, h = sim.hero; h.pos = { x: 0, y: e.pos.y + 0.2, z: -255 }; sim.physics.place(h); sim.wake(e); sim.alert(e, true); const bot = new Bot(sim, 0, rng(seed)); bot.stay = true; let both = 0;
      for (let t = 0; t < 7200 && alive(e) && alive(h); t++) { sim.step(bot.next()); sim.drain(); if (alive(e)) { const live = sim.actors.filter((a) => a.brain && a.state.name === 'attack' && a.state.t >= a.state.attack!.windup && a.state.t <= a.state.attack!.windup + a.state.attack!.active); if (live.length > 1 && live.includes(e)) both++; } }
      expect(both, `seed ${seed}`).toBe(0); expect(alive(e), `seed ${seed}`).toBe(false); sim.dispose();
    }
  }, 30000);
  it('the War Gate makes Ade whole, with every draught, on arrival and after each defeat', async () => {
    const sim = await Simulation.create({ ...L, loadout: ['ashboundBlade'] }, 2); sim.hero.hp = 40; sim.player.heals = 0; sim.progress.setCheckpoint('wargate', false); expect([sim.hero.hp, sim.player.heals]).toEqual([PLAYER.maxHp, PLAYER.heal.most]);
    sim.player.heals = 0; sim.killPlayer(); sim.respawn(); expect([sim.hero.hp, sim.player.heals]).toEqual([PLAYER.maxHp, PLAYER.heal.most]); sim.dispose();
  });
});
