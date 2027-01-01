import { describe, expect, it } from 'vitest';
import { LINES } from '../src/config/story';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Simulation } from '../src/sim/simulation';
import { emptyInput } from '../src/sim/types';

const play = async (skipAt: number[] = []) => {
  const sim = await Simulation.create(L, 1), seen: string[] = []; sim.progress.playCutscene('opening'); const c = sim.cutscene!; let t = 0;
  for (; sim.cutscene && t < 100 * 60; t++) { const i = emptyInput(); if (skipAt.includes(t)) i.pressed.dodge = true; sim.step(i); for (const e of sim.drain()) { if (e.type === 'say') seen.push(e.lines); if (e.type === 'place') seen.push(e.title); } }
  return { sim, seen, seconds: t / 60, def: c.def };
};
describe('the opening', () => {
  it('runs between 60 and 90 seconds, says every line and shows the title', async () => {
    const r = await play(); expect(r.seconds).toBeGreaterThan(60); expect(r.seconds).toBeLessThan(90); expect(r.seen.filter((s) => s.startsWith('opening')).length).toBe(12); for (const s of r.seen.filter((x) => x.startsWith('opening'))) expect(LINES[s]?.length).toBeGreaterThan(0); expect(r.seen.at(-1)).toBe('Kingdoms of Ash');
    const end = r.def.leave!; expect(Math.hypot(r.sim.hero.pos.x - end.x, r.sim.hero.pos.z - end.z)).toBeLessThan(0.7); expect(r.sim.hero.state.name).toBe('move'); expect([...r.sim.player.owned]).toEqual(['fists']); r.sim.dispose();
  });
  it('needs two presses to skip, and then leaves play exactly where the whole film would', async () => {
    const one = await play([120]); expect(one.seconds).toBeGreaterThan(60); one.sim.dispose();
    for (const at of [200, 2300, 3000, 3650]) { const r = await play([at, at + 40]); expect(r.seconds).toBeLessThan(at / 60 + 2); const h = r.sim.hero, end = r.def.leave!; expect(Math.hypot(h.pos.x - end.x, h.pos.z - end.z)).toBeLessThan(0.7); expect(h.state.name).toBe('move'); for (let i = 0; i < 90; i++) r.sim.step({ ...emptyInput(), moveZ: -1 }); expect(h.pos.z).toBeLessThan(end.z - 1); expect(r.sim.progress.objective).not.toBe(''); r.sim.dispose(); }
  });
  it('sends the soldiers back to their posts and leaves no trace of the places it showed, watched or skipped', async () => {
    for (const skip of [[], [200, 240], [1500, 1540], [1750, 1790]]) {
      const { sim } = await play(skip);
      for (const e of sim.actors) if (e.brain) { const s = e.brain.spawn; expect(Math.hypot(e.pos.x - s.x, e.pos.z - s.z), s.id).toBeLessThan(0.3); expect(e.state.name).toBe(s.behaviour === 'kneel' ? 'dormant' : 'move'); expect(e.brain.ember).toBeUndefined(); expect(e.hp).toBe(e.maxHp); }
      expect(sim.progress.checkpoint.id).toBe('road'); sim.dispose();
    }
  });
});
describe('the first Ashbound soldier', () => {
  it('kneels in the road in front of Ade, is shown getting up, and then fights', async () => {
    const sim = await Simulation.create(L, 1), e = sim.actors.find((a) => a.brain?.spawn.id === 'road-1')!; let shown = false, struck = false;
    for (let t = 0; t < 40 * 60; t++) { if (sim.cutscene?.def.id === 'first-soldier') { shown = true; expect(Math.hypot(e.pos.x - 1.4, e.pos.z + 11.5)).toBeLessThan(0.3); } sim.step({ ...emptyInput(), moveZ: sim.hero.pos.z > -7 ? -1 : 0, moveX: sim.hero.pos.x < 1 ? 0.3 : 0 }); if (e.state.name === 'attack') struck = true; }
    expect(shown).toBe(true); expect(struck).toBe(true); sim.dispose();
  });
});
