import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BOW } from '../src/config/arsenal';
import type { Input } from '../src/input/input';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { terrainHeight } from '../src/level/terrain';
import { CameraRig } from '../src/render/cameraRig';
import { Bot } from '../src/sim/bot';
import { rng } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';
import { emptyInput, type InputFrame } from '../src/sim/types';

/** Ade with the bow and the real camera behind him, driven the way a hand on a mouse drives them. */
async function archer(quest: string, x: number, z: number, shot: string[] = []) {
  const sim = await Simulation.create({ ...L, spawns: [], triggers: [] }, 3), cam = new PerspectiveCamera(52, 1.6, 0.1, 900), rig = new CameraRig(cam), input = { yaw: Math.PI, pitch: 0.1, idle: 0, locked: false, aiming: false } as unknown as Input;
  sim.give('bow'); sim.progress.taken.add('bow'); for (const s of shot) sim.progress.shot.add(s); sim.progress.quest.to(L.objectives.findIndex((o) => o.id === quest), true); sim.hero.pos = { x, y: terrainHeight(x, z) + 0.05, z }; sim.hero.prev = { ...sim.hero.pos }; sim.physics.place(sim.hero); rig.snap(sim);
  const frame = (f: Partial<InputFrame> = {}) => { const aim = rig.aimPoint(sim); sim.step({ ...emptyInput(), lookYaw: input.yaw, aim: aim.at, ...f }); rig.update(1 / 60, 1, sim, input); sim.drain(); return aim.foe; };
  /** Brings the reticle to a point, holding the bow drawn. */
  const rest = (p: { x: number; y: number; z: number }) => { let on = false; for (let i = 0; i < 150; i++) { const v = new Vector3(p.x, p.y, p.z); cam.updateMatrixWorld(); v.project(cam); input.yaw -= v.x * 0.12; input.pitch -= v.y * 0.08; on = frame({ blockHeld: true }); } return on; };
  const shoot = () => { frame({ blockHeld: true, pressed: { light: true } }); for (let i = 0; i < 70; i++) frame({ blockHeld: true }); };
  return { sim, frame, rest, shoot };
}
const target = (id: string) => L.targets.find((t) => t.id === id)!;

describe('hanging marks', () => {
  it('a gourd under the reticle is hit, from wherever he stands in the camp', async () => {
    const miss: string[] = [];
    for (const [x, z] of [[-6, -102], [-2, -100], [1, -104], [-8, -104]]) for (const id of ['gourd-a', 'gourd-b', 'gourd-c']) {
      const a = await archer('gourds', x, z), t = target(id); const on = a.rest(t); a.shoot(); if (!on || !a.sim.progress.shot.has(id)) miss.push(`${id} from ${x},${z} on=${on}`); a.sim.dispose();
    }
    expect(miss).toEqual([]);
  }, 30000);
  it('a reticle a little beside it still counts, and one well beside it does not', async () => {
    const t = target('gourd-b'), near = await archer('gourds', -5, -102); near.rest({ ...t, x: t.x + 0.55 }); near.shoot(); expect(near.sim.progress.shot.has(t.id)).toBe(true);
    const wide = await archer('gourds', -5, -102); wide.rest({ ...t, x: t.x + 1.5 }); wide.shoot(); expect(wide.sim.progress.shot.has(t.id)).toBe(false); near.sim.dispose(); wide.sim.dispose();
  }, 20000);
  it('so is the rope of the bridge', async () => { const a = await archer('rope', 2, -120.5, ['gourd-a', 'gourd-b', 'gourd-c']); a.rest(target('rope')); a.shoot(); expect(a.sim.progress.shot.has('rope')).toBe(true); a.sim.dispose(); }, 20000);
  it('a click before the string is back is not lost', async () => { const a = await archer('gourds', -5, -102); a.frame({ blockHeld: true, pressed: { light: true } }); for (let i = 0; i < 40; i++) a.frame({ blockHeld: true }); expect(a.sim.player.arrows).toBe(BOW.first - 1); a.sim.dispose(); });
});

describe('an empty quiver', () => {
  for (const [quest, store, x, z, shot] of [['gourds', 'arrows-camp', -4, -103, []], ['rope', 'arrows-gully', 1.6, -119, ['gourd-a', 'gourd-b', 'gourd-c']]] as const) it(`never ends the journey: ${quest}`, async () => {
    const a = await archer(quest, x, z, [...shot]), { sim } = a, at = L.interactables.find((i) => i.id === store)!, bot = new Bot(sim, 1, rng(2));
    for (let round = 0; round < 3; round++) {
      sim.player.arrows = 0; expect(sim.progress.quest.refill).toBe(store); expect(sim.progress.quest.mark()).toMatchObject({ x: at.x, z: at.z });
      for (let i = 0; i < 3600 && sim.player.arrows === 0; i++) { sim.step(bot.next()); sim.drain(); } expect(sim.player.arrows, `round ${round}`).toBeGreaterThanOrEqual(BOW.rest);
    }
    sim.dispose();
  }, 30000);
});
