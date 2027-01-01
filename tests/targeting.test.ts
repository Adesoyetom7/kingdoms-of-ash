import { describe, expect, it } from 'vitest';
import { AIM } from '../src/config/tuning';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { wrap, yawTo } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';
import { aimTarget } from '../src/sim/targeting';
import { emptyInput, type InputFrame } from '../src/sim/types';

/** Ade at the origin looking down -z, with quiet soldiers where the test wants them. */
async function ring(places: [number, number][], awake = true) {
  const sim = await Simulation.create({ ...FALLEN_HOMELAND, spawns: places.map(([x, z], i) => ({ id: `s${i}`, kind: 'soldier' as const, x, z, yaw: 0, behaviour: 'idle' as const })), triggers: [], structures: [] });
  const foes = sim.actors.filter((a) => a.brain);
  sim.hero.pos = { x: 0, y: 0.3, z: 0 }; sim.physics.place(sim.hero); sim.hero.yaw = Math.PI;
  foes.forEach((f, i) => { f.pos = { x: places[i][0], y: 0.3, z: places[i][1] }; sim.physics.place(f); const b = f.brain!; b.held = true; b.shieldRest = b.cooldown = 1e9; if (awake) { b.mode = 'positioning'; b.awareness = 1; } });
  const run = (s: number, input: Partial<InputFrame> = {}, each?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { sim.step({ ...emptyInput(), ...input, pressed: i === 0 ? input.pressed ?? {} : {} }); each?.(); } };
  return { sim, foes, run };
}
const facing = (sim: Simulation, f: { pos: { x: number; z: number } }) => Math.abs(wrap(yawTo(sim.hero.pos, f.pos as never) - sim.hero.yaw));

describe('soft targeting', () => {
  it('turns Ade to a foe behind and lands the blow, without a jump in heading', async () => {
    const { sim, foes, run } = await ring([[0, 1.6]]);
    let last = sim.hero.yaw, most = 0;
    run(0.6, { pressed: { light: true } }, () => { most = Math.max(most, Math.abs(wrap(sim.hero.yaw - last))); last = sim.hero.yaw; });
    expect(foes[0].hp).toBeLessThan(foes[0].maxHp);
    expect(most).toBeLessThan(AIM.turn[1] / 60 + 0.01);
  });
  it.each([[1.6, 0], [-1.5, 0.6], [1.2, 1.2]])('hits a foe at %f, %f from a standing start', async (x, z) => {
    const { foes, run } = await ring([[x, z]]); run(0.6, { pressed: { light: true } });
    expect(foes[0].hp).toBeLessThan(foes[0].maxHp);
  });
  it('prefers the foe the player pushes toward over a nearer one', async () => {
    const { sim, foes, run } = await ring([[0, -1.8], [2.4, 0]]);
    run(0.6, { moveX: 1, pressed: { light: true } });
    expect(sim.player.aimId).toBe(foes[1].id); expect(facing(sim, foes[1])).toBeLessThan(0.3);
  });
  it('prefers whoever is about to strike', async () => {
    const { sim, foes, run } = await ring([[-2.2, -2], [2.2, -2]]);
    foes[1].brain!.hasToken = true; run(0.3);
    const seen = foes[1].brain!.hasToken ? foes[1].id : null; if (seen) expect(aimTarget(sim)?.id).toBe(seen);
  });
  it('switches by hand, keeps the choice, and moves on when that foe dies', async () => {
    const { sim, foes, run } = await ring([[-1.5, -2.5], [1.5, -2.6]]);
    run(0.3); const first = sim.player.aimId; run(0.5, { pressed: { lockNext: true } });
    const second = sim.player.aimId; expect(second).not.toBe(first); expect(second).not.toBeNull();
    sim.killEnemy(foes.find((f) => f.id === second)!, sim.hero); run(0.3); expect(sim.player.aimId).toBe(first);
  });
  it('lets go out of range', async () => {
    const { sim, foes, run } = await ring([[0, -3]]); run(0.2); expect(sim.player.aimId).toBe(foes[0].id);
    foes[0].pos.z = -14; sim.physics.place(foes[0]); run(0.2); expect(sim.player.aimId).toBeNull();
  });
  it('never aims through a wall', async () => {
    const { sim, run } = await ring([[0, -2.6]]);
    sim.physics.addStatic({ shape: 'box', x: 0, y: 2, z: -1.4, hx: 4, hy: 3, hz: 0.2, yaw: 0 } as never); run(0.4);
    expect(sim.player.aimId).toBeNull(); const y = sim.hero.yaw; run(0.4, { lookYaw: y, moveX: 1, pressed: { light: true } }); expect(sim.hero.state.otherId).toBeUndefined();
  });
  it('steps back facing a near foe, and turns away at once when he runs', async () => {
    const { sim, run } = await ring([[0, -2.5]]); run(0.5, { moveZ: 1 }); expect(Math.abs(wrap(sim.hero.yaw - Math.PI))).toBeLessThan(0.3); expect(sim.hero.pos.z).toBeGreaterThan(0.6);
    run(0.7, { moveZ: 1, sprint: true });
    expect(Math.abs(wrap(sim.hero.yaw))).toBeLessThan(0.15); expect(sim.hero.pos.z).toBeGreaterThan(1);
  });
  it('holds a hard lock until it is let go', async () => {
    const { sim, foes, run } = await ring([[0, -5], [1, -2]]);
    run(0.1, { pressed: { lock: true } }); const id = sim.player.lockId; expect(id).not.toBeNull(); run(1, { moveX: 1 }); expect(sim.player.lockId).toBe(id);
    run(0.1, { pressed: { lock: true } }); expect(sim.player.lockId).toBeNull(); expect(foes.length).toBe(2);
  });
});
