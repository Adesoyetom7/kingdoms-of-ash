import { describe, expect, it } from 'vitest';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { terrainHeight } from '../src/level/terrain';
import { Simulation } from '../src/sim/simulation';
import type { InputFrame } from '../src/sim/types';

const input = (o: Partial<InputFrame>): InputFrame => ({ moveX: 0, moveZ: 0, lookYaw: 0, sprint: false, walk: false, blockHeld: false, heavyHeld: false, pressed: {}, ...o });
async function at(x: number, z: number, yaw: number, y = terrainHeight(x, z) + 0.05) {
  const sim = await Simulation.create({ ...FALLEN_HOMELAND, spawns: [], triggers: [] }, 1), p = sim.hero; p.pos = { x, y, z }; p.yaw = yaw; sim.physics.place(p);
  /** Runs towards yaw for some seconds and jumps every `every` frames. */
  const run = (s: number, every = 0, on?: () => void, more: Partial<InputFrame> = {}) => { for (let i = 1; i <= s * 60; i++) { sim.player.stamina = 100; sim.advance(1 / 60, input({ moveX: Math.sin(yaw), moveZ: Math.cos(yaw), lookYaw: yaw, pressed: every && i % every === 0 ? { jump: true } : {}, ...more })); on?.(); } };
  return { sim, p, run, y0: y };
}

/** A plain wall across the flat floor of the Throne Court: its face is at z = -181.5. */
async function facing(z: number, x = 0, yaw = Math.PI) { const r = await at(x, z, yaw); r.sim.physics.addStatic({ shape: 'box', x: 0, y: 11, z: -182, hx: 9, hy: 4, hz: 0.5, yaw: 0 }); return r; }

describe('jumping at things', () => {
  it('does not jump with a wall in his face, and spends nothing on it', async () => {
    const { sim, p, run } = await facing(-179.5); run(1.2); const y = p.pos.y; let jumped = false;
    run(2, 30, () => { jumped ||= sim.drain().some((e) => e.type === 'jump'); }); expect(jumped).toBe(false); expect(p.pos.y).toBeCloseTo(y, 1); sim.dispose();
  });
  it('holds a running jump back so he lands in front of the wall without running on in the air', async () => {
    const { sim, p, run } = await facing(-177.8); run(0.35); const y0 = p.pos.y; run(0.02, 1); let pressing = 0, top = 0;
    expect(p.state.name).toBe('jump');
    run(0.75, 0, () => { top = Math.max(top, p.pos.y); if (!p.grounded && p.pos.z < -181 && Math.hypot(p.vx, p.vz) > 1.5) pressing++; });
    expect(pressing / 60).toBeLessThan(0.1); expect(top - y0).toBeGreaterThan(0.5); expect(p.grounded).toBe(true); sim.dispose();
  });
  it('cannot be used to climb a steep bank', async () => {
    for (const [x, z] of [[-9, -10], [-14, -50]]) { const { sim, p, run, y0 } = await at(x, z, -Math.PI / 2); let top = 0; run(7, 40, () => { if (p.grounded) top = Math.max(top, p.pos.y - y0); }); expect(top).toBeLessThan(2); sim.dispose(); }
  });
  it('jumps freely in the open', async () => {
    const { sim, p, run, y0 } = await at(0, 4, Math.PI); run(0.5); const z = p.pos.z; run(0.02, 1); let top = 0; run(0.6, 0, () => { top = Math.max(top, p.pos.y); }); expect(top - y0).toBeGreaterThan(0.7); expect(z - p.pos.z).toBeGreaterThan(2); sim.dispose();
  });
});

describe('walking into things', () => {
  it('stops his legs at a wall, and still lets him slide along one', async () => {
    const a = await facing(-179.5); a.run(1.5); expect(Math.hypot(a.p.vx, a.p.vz)).toBeLessThan(1.2); a.sim.dispose();
    const b = await facing(-180.6, -3, Math.PI - 0.7); const x = b.p.pos.x; b.run(1); expect(Math.abs(b.p.pos.x - x)).toBeGreaterThan(1); b.sim.dispose();
  });
});

describe('marked climbs', () => {
  const link = FALLEN_HOMELAND.links.find((l) => l.kind === 'climb')!;
  it('a jump at the ledge climbs it: he lines up first, never teleports, and ends on top', async () => {
    const { sim, p, run } = await at(link.from.x + 0.7, link.from.z + 0.6, Math.PI, link.from.y + 0.05); run(0.1); run(0.02, 1); expect(p.state.name).toBe('traverse');
    let far = 0, before = { ...p.pos }, lined = 9; run(3, 0, () => { far = Math.max(far, Math.hypot(p.pos.x - before.x, p.pos.y - before.y, p.pos.z - before.z)); if (p.state.name === 'traverse' && p.state.fired && lined === 9) lined = Math.abs(p.state.dirX! - link.from.x); before = { ...p.pos }; }, { moveX: 0, moveZ: 0 });
    expect(lined).toBeLessThan(0.15); expect(far).toBeLessThan(0.16); expect(p.pos.y).toBeGreaterThan(link.to.y - 0.1); expect(p.grounded).toBe(true); sim.dispose();
  });
  it('is not offered when the ledge is blocked', async () => {
    const { sim } = await at(link.from.x, link.from.z, Math.PI, link.from.y + 0.05); expect(sim.progress.prompt()?.text).toBe(link.prompt);
    sim.physics.addStatic({ shape: 'box', x: link.to.x, y: link.to.y + 1, z: link.to.z, hx: 1, hy: 1, hz: 0.6, yaw: 0 }); expect(sim.progress.prompt()?.text).not.toBe(link.prompt); expect(sim.progress.tryInteract()).toBe(false); sim.dispose();
  });
});
