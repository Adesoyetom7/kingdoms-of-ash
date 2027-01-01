import { beforeAll, describe, expect, it } from 'vitest';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { rng } from '../src/sim/math';
import type { Save } from '../src/sim/progress';
import { Simulation } from '../src/sim/simulation';

const saves: Record<string, Save> = {};
beforeAll(async () => {
  const sim = await Simulation.create(L, 3), bot = new Bot(sim, 1, rng(3)); let end = false;
  for (let i = 0; i < 20 * 3600 && !end; i++) { sim.step(bot.next()); for (const e of sim.drain()) { if (e.type === 'checkpoint') saves[e.id] = JSON.parse(JSON.stringify(sim.progress.save())) as Save; if (e.type === 'end') end = true; } }
  sim.dispose();
}, 60000);
const resume = async (id: string) => { const sim = await Simulation.create(L, 7); sim.progress.restore(saves[id]); return sim; };
/** Plays on until something happens, or gives up. */
const until = (sim: Simulation, bot: Bot, minutes: number, stop: () => boolean) => { let end = false; for (let i = 0; i < minutes * 3600 && !stop() && !end; i++) { if (sim.canRespawn) sim.respawn(); sim.step(bot.next()); for (const e of sim.drain()) if (e.type === 'end') end = true; } return stop() || end; };

describe('coming back', () => {
  it('a saved journey resumes at its checkpoint, armed as before, and its next objective can be met', async () => {
    expect(Object.keys(saves).length).toBe(L.checkpoints.length - 1);
    for (const [id, s] of Object.entries(saves)) {
      const sim = await resume(id), c = L.checkpoints.find((k) => k.id === id)!, was = s.quest;
      expect(Math.hypot(sim.hero.pos.x - c.x, sim.hero.pos.z - c.z), id).toBeLessThan(0.6); expect(sim.player.weapon, id).toBe(s.weapon); expect([...sim.player.owned].sort(), id).toEqual([...s.owned].sort());
      for (const f of s.fallen) expect(sim.fallen.has(f), `${id} ${f}`).toBe(true);
      expect(until(sim, new Bot(sim, 1, rng(5)), 4, () => sim.progress.quest.index > was), `${id}: objective ${was}`).toBe(true); sim.dispose();
    }
  }, 90000);
  for (const [boss, from] of [['commander', 'wargate'], ['general', 'court']] as const) it(`losing to the ${boss} starts that fight again, whole, without the scene before it`, async () => {
    const sim = await resume(from), bot = new Bot(sim, 1, rng(4)), foe = () => sim.foe(boss)!;
    expect(until(sim, bot, 5, () => foe().hp < foe().maxHp * 0.6 && !sim.cutscene)).toBe(true); expect(sim.progress.sealed?.boss ?? boss).toBe(boss);
    sim.killPlayer(); for (let i = 0; i < 60 * 4 && !sim.canRespawn; i++) { sim.step(bot.next()); sim.drain(); } expect(sim.canRespawn).toBe(true); sim.respawn(); sim.drain();
    const e = foe(), c = sim.progress.checkpoint; expect(e.hp).toBe(e.maxHp); expect(e.posture).toBe(0); expect(e.brain!.phase).toBe(0); expect(sim.progress.sealed).toBeNull(); expect(Math.hypot(sim.hero.pos.x - c.x, sim.hero.pos.z - c.z)).toBeLessThan(0.6); expect(sim.hero.hp).toBe(sim.hero.maxHp);
    let scene = ''; expect(until(sim, bot, 5, () => { if (sim.cutscene) scene = sim.cutscene.def.id; return sim.fallen.has(boss); })).toBe(true); expect(scene).not.toBe(`${boss}-intro`); sim.dispose();
  }, 60000);
});
