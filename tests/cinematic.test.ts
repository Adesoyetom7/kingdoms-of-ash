import { describe, expect, it } from 'vitest';
import { LINES, STORY_TEXTS } from '../src/config/story';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { Simulation } from '../src/sim/simulation';
import type { TriggerAction } from '../src/level/types';
import { emptyInput } from '../src/sim/types';

const play = async (id: string, skipAt: number[] = []) => {
  const sim = await Simulation.create(L, 1), said: string[] = []; sim.progress.playCutscene(id); const def = sim.cutscene!.def; let t = 0;
  for (; sim.cutscene && t < 90 * 60; t++) { const i = emptyInput(); if (skipAt.includes(t)) i.pressed.dodge = true; sim.step(i); for (const e of sim.drain()) if (e.type === 'say') said.push(e.lines); }
  return { sim, said, seconds: t / 60, def };
};
describe('words', () => {
  it('has every line, page and name that the level asks for', () => {
    const acts: TriggerAction[] = [...L.triggers.flatMap((t) => t.actions), ...L.objectives.flatMap((o) => [...(o.begin ?? []), ...(o.then ?? [])]), ...L.interactables.flatMap((i) => i.then ?? []), ...L.cutscenes.flatMap((c) => [...(c.then ?? []), ...(c.cues ?? [])])];
    for (const a of acts) { if (a.type === 'say') expect(LINES[a.lines]?.length, a.lines).toBeGreaterThan(0); if (a.type === 'text') expect(STORY_TEXTS[a.id as keyof typeof STORY_TEXTS], a.id).toBeDefined(); } for (const c of L.cutscenes) if (c.lines) expect(LINES[c.lines]?.length, c.id).toBeGreaterThan(0);
  });
  it('never tells what Kael will do, and keeps Obarun as the one to blame', () => { const all = JSON.stringify([LINES, STORY_TEXTS]); expect(all).not.toMatch(/Kael/i); expect(all).toMatch(/Obarun/); });
});
describe('scenes', () => {
  it('films only the great moments', () => { expect(L.cutscenes.map((c) => c.id).sort()).toEqual(['blessing', 'commander-falls', 'commander-intro', 'gate', 'general-falls', 'general-intro', 'oathkeeper']); });
  it('introduces the Commander and the General briefly, wakes them, and hands control straight back', async () => {
    for (const [id, who] of [['commander-intro', 'commander'], ['general-intro', 'general']]) for (const skip of [[], [60, 100]]) {
      const { sim, seconds, said } = await play(id, skip); expect(seconds, id).toBeLessThan(skip.length ? 3.5 : 22); if (!skip.length) expect(said.length).toBeGreaterThan(0); expect(sim.hero.state.name).toBe('move'); expect(sim.foe(who)!.state.name).not.toBe('dormant'); sim.dispose();
    }
  }, 20000);
  it('lets the last words of the General be heard, then ends the chapter, watched or skipped', async () => { for (const skip of [[], [60, 100]]) { const { sim, seconds } = await play('general-falls', skip); if (!skip.length) expect(seconds).toBeGreaterThan(15); expect(sim.hero.state.name).toBe('move'); sim.dispose(); } });
});
describe('the road', () => {
  it('begins with empty hands and no film, and the first of the Ashbound kneels in plain view', async () => {
    const sim = await Simulation.create(L, 1), e = sim.foe('road-1')!; let struck = false; for (let i = 0; i < 30; i++) sim.step(emptyInput()); expect(sim.cutscene).toBeNull(); expect(e.state.name).toBe('dormant'); expect([...sim.player.owned]).toEqual(['fists']);
    for (let t = 0; t < 40 * 60; t++) { sim.step({ ...emptyInput(), moveZ: sim.hero.pos.z > -7 ? -1 : 0, moveX: sim.hero.pos.x < 1 ? 0.3 : 0 }); struck ||= e.state.name === 'attack'; } expect(struck).toBe(true); sim.dispose();
  });
});
