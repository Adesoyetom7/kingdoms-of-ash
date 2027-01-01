import { describe, expect, it } from 'vitest';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { rng } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';

const report = (n: string, r: { seconds: number; log: object }) => process.stderr.write(`\n${n} ${r.seconds}s ${JSON.stringify(r.log)}\n`);

async function play(skill: number, seed: number, minutes = 14) {
  const sim = await Simulation.create(FALLEN_HOMELAND, seed), bot = new Bot(sim, skill, rng(seed));
  const log = { deaths: 0, falls: 0, executions: 0, parries: 0, lore: 0, takedowns: 0, checkpoints: [] as string[], places: [] as string[] };
  for (let i = 0; i < minutes * 3600 && !sim.progress.victory; i++) {
    sim.step(bot.next());
    for (const e of sim.drain()) {
      if (e.type === 'playerDeath') log.deaths++;
      if (e.type === 'fell') log.falls++;
      if (e.type === 'executeImpact') log.executions++;
      if (e.type === 'takedownImpact') log.takedowns++;
      if (e.type === 'parried') log.parries++;
      if (e.type === 'lore') log.lore++;
      if (e.type === 'checkpoint') log.checkpoints.push(e.id);
      if (e.type === 'place') log.places.push(e.title);
    }
  }
  return { sim, bot, log, seconds: Math.round(sim.time) };
}

describe('full playthrough', () => {
  it('a skilled player can finish the slice from the road to the throne', async () => {
    const r = await play(1, 3);
    const p = r.sim.hero.pos;
    expect(r.sim.progress.victory, `stopped at step ${r.bot.step} (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) state ${r.sim.hero.state.name} ${JSON.stringify(r.log)}`).toBe(true);
    expect(r.log.checkpoints).toEqual(['village', 'shrine', 'shrine', 'court']);
    expect(r.log.places).toEqual(['The Ashen Village', 'The Royal Market', 'The Ancestral Shrine', 'The Oathkeeper', 'The Warfield']);
    expect(r.log.falls).toBe(0); for (const a of ['bow', 'ashboundBlade', 'oathkeeper'] as const) expect(r.sim.player.owned.has(a), a).toBe(true); expect(r.log.takedowns).toBe(1);
    report('skilled', r);
  });
  it('a less careful player still finishes', async () => {
    const r = await play(0.55, 11, 30);
    report('weaker', r);
    expect(r.sim.progress.victory).toBe(true);
  });
});
