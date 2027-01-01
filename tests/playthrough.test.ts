import { describe, expect, it } from 'vitest';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { rng } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';

/** Follows the objectives and nothing else, from a new game to the last page. */
async function play(skill: number, seed: number, minutes = 25) {
  const sim = await Simulation.create(L, seed), bot = new Bot(sim, skill, rng(seed));
  const log = { end: false, deaths: 0, falls: 0, executions: 0, takedowns: 0, parries: 0, goals: [] as string[], checkpoints: [] as string[], scenes: [] as string[], pages: [] as string[] }; let goal = '';
  for (let i = 0; i < minutes * 3600 && !log.end; i++) {
    sim.step(bot.next()); const o = sim.progress.quest.current; if (o && o.id !== goal) { goal = o.id; log.goals.push(goal); }
    if (sim.cutscene && log.scenes.at(-1) !== sim.cutscene.def.id) log.scenes.push(sim.cutscene.def.id);
    for (const e of sim.drain()) {
      if (e.type === 'playerDeath') log.deaths++; if (e.type === 'fell') log.falls++; if (e.type === 'executeImpact') log.executions++; if (e.type === 'takedownImpact') log.takedowns++; if (e.type === 'parried') log.parries++;
      if (e.type === 'checkpoint') log.checkpoints.push(e.id); if (e.type === 'text') log.pages.push(e.id); if (e.type === 'end') log.end = true;
    }
  }
  const p = sim.hero.pos, where = `stopped at "${goal}" (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) ${sim.hero.state.name}`; process.stderr.write(`\nskill ${skill}: ${Math.round(sim.time)}s ${JSON.stringify({ ...log, goals: log.goals.length, checkpoints: log.checkpoints.length })}\n`); return { sim, log, where };
}

describe('the chapter from a new game', () => {
  it('can be finished by following the objectives, in the order of the story', async () => {
    const { sim, log, where } = await play(1, 3); expect(log.end, where).toBe(true); expect(log.falls).toBe(0);
    expect(log.goals).toEqual(L.objectives.map((o) => o.id)); expect(log.pages).toEqual(['hunter', 'silent', 'commander', 'sanctuary', 'whispering']);
    for (const a of ['bow', 'ashboundBlade', 'oathkeeper'] as const) expect(sim.player.owned.has(a), a).toBe(true);
    for (const s of ['commander-intro', 'commander-falls', 'oathkeeper', 'gate', 'general-intro', 'general-falls']) expect(log.scenes, s).toContain(s); expect(new Set(log.checkpoints).size).toBe(L.checkpoints.length - 1); sim.dispose();
  }, 60000);
  it('can be finished by someone who seldom reacts, and hurts far more', async () => { const { sim, log, where } = await play(0.3, 5); expect(log.end, where).toBe(true); sim.dispose(); }, 60000);
  it('arms him in order: nothing, the bow, the blade, the Oathkeeper', async () => {
    const sim = await Simulation.create(L, 7), bot = new Bot(sim, 1, rng(7)), won: string[] = []; expect([...sim.player.owned]).toEqual(['fists']);
    for (let i = 0; i < 12 * 3600 && won.length < 3; i++) { sim.step(bot.next()); sim.drain(); for (const a of sim.player.owned) if (a !== 'fists' && !won.includes(a)) won.push(a); if (!sim.player.owned.has('ashboundBlade')) expect(sim.fallen.has('commander')).toBe(false); }
    expect(won).toEqual(['bow', 'ashboundBlade', 'oathkeeper']); sim.dispose();
  }, 60000);
});
