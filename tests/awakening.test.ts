import { describe, expect, it } from 'vitest';
import { ARSENAL } from '../src/config/arsenal';
import { ATTACKS } from '../src/config/attacks';
import { ABILITIES } from '../src/config/abilities';
import { ENEMIES } from '../src/config/enemies';
import { PLAYER } from '../src/config/tuning';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { strike } from '../src/sim/combat';
import { rng } from '../src/sim/math';
import type { Save } from '../src/sim/progress';
import { Simulation } from '../src/sim/simulation';
import { emptyInput, type SimEvent } from '../src/sim/types';
import { duel } from './duel';

const shrine = L.interactables.find((i) => i.id === 'shrine')!, step = (sim: Simulation, s: number) => { const out: SimEvent[] = []; for (let i = 0; i < s * 60; i++) { sim.step(emptyInput()); out.push(...sim.drain()); } return out; };
const stats = (sim: Simulation) => [sim.hero.maxHp, sim.hero.hp, sim.player.maxStamina, sim.player.stamina, sim.player.heals];
const index = (id: string) => L.objectives.findIndex((o) => o.id === id);
const DEFENDERS = ['court-1', 'court-2', 'court-3', 'court-4', 'hall-1', 'hall-2'];
const before = (o: Partial<Save>): Save => ({ v: 3, checkpoint: 'shrine', quest: index('kneel'), taken: ['oathkeeper'], shot: [], fired: [], scenes: ['oathkeeper'], opened: [], fallen: L.spawns.map((s) => s.id).filter((id) => id !== 'general' && !id.startsWith('risen')), lore: [], owned: ['fists', 'bow', 'ashboundBlade', 'oathkeeper'], weapon: 'oathkeeper', arrows: 12, gate: false, ...o });
const from = async (o: Partial<Save> = {}, seed = 3) => { const sim = await Simulation.create(L, seed); sim.progress.restore(before(o)); sim.drain(); return sim; };

describe('the ancestral blessing', () => {
  it('makes him whole and stronger, sets a checkpoint, and can never be had twice', async () => {
    const sim = await from(); expect([sim.hero.maxHp, sim.player.maxStamina]).toEqual([250, 150]); sim.hero.hp = 20; sim.player.stamina = 3; sim.player.heals = 0;
    sim.progress.finishInteract(shrine); expect(stats(sim)).toEqual([300, 300, 180, 180, 5]); expect(sim.progress.checkpoint.id).toBe('shrine'); expect(sim.abilities.unlocked.has('ancestralWrath')).toBe(true);
    const said = step(sim, 18); expect(sim.cutscene).toBeNull(); expect(said.filter((e) => e.type === 'place')).toEqual([{ type: 'place', title: 'Oathkeeper Awakened', subtitle: 'Ancestral Wrath Unlocked' }]); expect(said.some((e) => e.type === 'hint' && e.text === 'wrath')).toBe(true);
    for (let n = 0; n < 5; n++) { sim.progress.finishInteract(shrine); expect(sim.cutscene).toBeNull(); expect(stats(sim)).toEqual([300, 300, 180, 180, 5]); }
    sim.killPlayer(); step(sim, 2); sim.respawn(); expect(stats(sim)).toEqual([300, 300, 180, 180, 5]); sim.progress.finishInteract(shrine); expect(stats(sim)).toEqual([300, 300, 180, 180, 5]);
    const again = await Simulation.create(L, 5), kept = JSON.parse(JSON.stringify(sim.progress.save())) as Save; again.progress.restore(kept); again.progress.restore(again.progress.save()); expect(stats(again)).toEqual([300, 300, 180, 180, 5]); again.progress.finishInteract(shrine); expect(stats(again)).toEqual([300, 300, 180, 180, 5]); expect(again.cutscene).toBeNull(); sim.dispose(); again.dispose();
  });
  it('gives everything even when the scene is skipped, and holds the way to the General shut until then', async () => {
    const sim = await from({ fallen: [...before({}).fallen, 'risen-1', 'risen-2', 'risen-3'] }); step(sim, 1); expect(sim.progress.opened.has('ward')).toBe(false); sim.progress.finishInteract(shrine); step(sim, 1);
    const seen: SimEvent[] = []; for (const t of [0, 30]) for (let i = 0; i < 31; i++) { sim.step({ ...emptyInput(), pressed: i === 0 && t >= 0 ? { dodge: true } : {} }); seen.push(...sim.drain()); }
    expect(sim.cutscene).toBeNull(); expect(seen.some((e) => e.type === 'place' && e.title === 'Oathkeeper Awakened')).toBe(true); expect(sim.hero.maxHp).toBe(300); step(sim, 1); expect(sim.progress.opened.has('ward')).toBe(true); sim.dispose();
  });
  it('picks up journeys saved before there was a blessing', async () => {
    const old = { v: 2 as const }, at = async (quest: number, o: Partial<Save> = {}) => { const sim = await from({ ...old, quest, ...o }), r = [sim.progress.quest.current?.id, sim.hero.maxHp]; sim.dispose(); return r; }, K = index('kneel');
    expect(await at(K - 1, { taken: [] })).toEqual(['oathkeeper', 250]); expect(await at(K)).toEqual(['kneel', 250]); expect(await at(K + 1, { checkpoint: 'field' })).toEqual(['field', 300]); expect(await at(K + 4, { checkpoint: 'court' })).toEqual(['general', 300]);
  });
});

describe('the awakened Oathkeeper', () => {
  const blow = async (id: string, blessed: boolean, arm: 'oathkeeper' | 'ashboundBlade' = 'oathkeeper') => { const { sim, foe } = await duel('soldier', 1.5, arm); if (blessed) sim.progress.bless(); foe.maxHp = foe.hp = 999; foe.maxPosture = 999; strike(sim, sim.hero, foe, ATTACKS[id]); return [999 - foe.hp, foe.posture].map((n) => Math.round(n * 10) / 10); };
  it('strikes as the brief asks', async () => {
    const poise = ENEMIES.soldier.poise ?? 1; expect(await blow('light1', true)).toEqual([45, 15 * poise]); expect(await blow('heavy', true)).toEqual([75, 54 * poise]); expect((await blow('riposte', true))[0]).toBe(90); expect((await blow('counter', true))[0]).toBe(90);
    expect((await blow('light1', true, 'ashboundBlade'))[0]).toBe(20); expect((await blow('light1', false))[0]).toBe(24); expect(ARSENAL.oathkeeper.awakened).toMatchObject({ posture: 1.5, stamina: 0.85, critical: 2 });
  });
  it('costs 15 percent less to swing', async () => { for (const [blessed, cost] of [[false, 8], [true, 6.8]] as const) { const { sim, run } = await duel('soldier', 9); if (blessed) { sim.progress.bless(); sim.player.stamina = 180; } const s = sim.player.stamina; run(1 / 60, { pressed: { light: true } }); expect(s - sim.player.stamina).toBeCloseTo(cost, 5); } });
});

describe('Ancestral Wrath', () => {
  const ready = async (kind: 'soldier' | 'general', gap: number) => { const d = await duel(kind, gap); d.sim.progress.bless(); d.run(0.1); return d; };
  it('does 120 to a foe well out of reach of the blade, once, then rests for 25 seconds', async () => {
    const d = await ready('soldier', 4.6); d.foe.maxHp = d.foe.hp = 500; d.foe.maxPosture = 500; d.run(1.6, { pressed: { ability: true } });
    expect(d.foe.hp).toBe(380); expect(d.foe.posture).toBeGreaterThan(70); expect(d.events.filter((e) => e.type === 'hit').length).toBe(1);
    d.run(1, { pressed: { ability: true } }); expect(d.saw('notReady')).toBe(1); expect(d.foe.hp).toBe(380); expect(d.sim.abilities.waiting('ancestralWrath')).toBeGreaterThan(20);
    d.run(ABILITIES.ancestralWrath.rest); expect(d.sim.abilities.waiting('ancestralWrath')).toBe(0);
  });
  it('brings the Oathkeeper to his hand, and does nothing before the shrine', async () => {
    const d = await duel('soldier', 4, 'ashboundBlade'); d.run(0.5, { pressed: { ability: true } }); expect(d.sim.hero.state.name).toBe('move'); d.sim.give('oathkeeper'); d.sim.player.weapon = 'ashboundBlade'; d.sim.progress.bless(); d.run(0.3, { pressed: { ability: true } }); expect([d.sim.player.weapon, d.sim.hero.state.attack?.id]).toEqual(['oathkeeper', 'wrath']);
  });
  it('stops the General in the middle of a blow, and Ade is not hurt while he casts it', async () => {
    const d = await ready('general', 3); d.attack('genSlam'); d.run(0.5); d.run(0.75, { pressed: { ability: true } }); expect(d.foe.state.name).toBe('hit'); expect(ENEMIES.general.hp - d.foe.hp).toBe(120); expect(d.foe.posture).toBeGreaterThan(75); d.run(1.2); expect(d.sim.hero.hp).toBe(250);
  });
});

describe('the Hollow General', () => {
  const blows = ENEMIES.general.attacks.concat(...(ENEMIES.general.stages ?? []).map((s) => s.attacks)).map((a) => a.id).concat('genAnswer').filter((id, i, l) => l.indexOf(id) === i);
  const length = (id: string): number => ATTACKS[id].chain ? 1 + length(ATTACKS[id].chain!) : 1;
  it('lands each swing once at most', async () => { for (const id of blows) { const d = await duel('general', 2.4); d.attack(id); while (d.foe.state.name === 'attack') d.run(1 / 60); expect(d.events.filter((e) => e.type === 'hit' && e.target === d.sim.hero.id).length, id).toBeLessThanOrEqual(length(id)); } }, 30000);
  it('being caught by the first blow of a string never forces the next: a guard raised after it stops the rest', async () => {
    for (const id of blows.filter((b) => ATTACKS[b].chain && b !== 'genWake')) { const d = await duel('general', 2.4); d.attack(id); let n = 0; while (d.sim.hero.hp === PLAYER.maxHp && n++ < 200) d.run(1 / 60); const hp = d.sim.hero.hp; expect(hp, id).toBeLessThan(PLAYER.maxHp); d.run(3, { blockHeld: true }); expect(d.sim.hero.hp, id).toBe(hp); expect(d.saw('blocked'), id).toBeGreaterThan(0); }
  }, 30000);
  it('the long string of his second life can be lived through after its first blow lands: guard the second, and step away from the red one', async () => {
    const d = await duel('general', 2.4); d.attack('genWake'); let n = 0; while (d.sim.hero.hp === PLAYER.maxHp && n++ < 200) d.run(1 / 60); const hp = d.sim.hero.hp; while (d.foe.state.attack?.id !== 'genWake3' && n++ < 400) d.run(1 / 60, { blockHeld: true }); expect(d.saw('blocked')).toBe(1);
    d.run(ATTACKS.genWake3.windup * 0.8); d.run(1.5, { pressed: { dodge: true }, moveZ: -1 }); expect(d.sim.hero.hp).toBe(hp);
  });
  it('a parry ends his ordinary string', async () => { const d = await duel('general', 2.4); d.attack('genCut'); d.run(ATTACKS.genCut.windup - 0.1); d.run(0.3, { pressed: { block: true }, blockHeld: true }); expect(d.saw('parried')).toBe(1); expect(d.foe.state.name).toBe('recoil'); });
  it('from the sanctuary door to his fall, blessed on the way', async () => {
    const sim = await from({ checkpoint: 'hall', quest: index('secure'), taken: [], scenes: [], fallen: before({}).fallen.filter((id) => !DEFENDERS.includes(id)), weapon: 'ashboundBlade', owned: ['fists', 'bow', 'ashboundBlade'] }), bot = new Bot(sim, 0.8, rng(8)); let end = false, cast = 0, met = 0, deaths = 0;
    for (let i = 0; i < 12 * 3600 && !end; i++) { sim.step(bot.next()); for (const e of sim.drain()) { if (e.type === 'end') end = true; if (e.type === 'playerDeath') deaths++; if (e.type === 'ability' && e.phase === 'peak') cast++; if (e.type === 'cutscene' && e.id === 'general-intro' && !e.on) met = sim.hero.maxHp; } }
    expect(end).toBe(true); expect(met).toBe(300); expect(cast).toBeGreaterThan(0); expect(deaths).toBeLessThan(4); expect(sim.hero.maxHp).toBe(300); sim.dispose();
  }, 60000);
});
