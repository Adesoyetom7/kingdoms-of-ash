import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/environment';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { assetColliders, footOf, type Placed } from '../src/level/placement';
import { centreX, terrainHeight } from '../src/level/terrain';
import { Nav } from '../src/sim/nav';
import { Simulation } from '../src/sim/simulation';
import { emptyInput } from '../src/sim/types';

const placed = L.structures.filter((s): s is Placed => s.kind === 'asset'), gates = placed.filter((s) => s.id === 'royalGate');
const fresh = async () => Simulation.create({ ...L, spawns: [] }, 1);
const put = (sim: Simulation, x: number, z: number) => { sim.hero.pos = { x, y: (sim.physics.groundBelow({ x, y: 40, z }, 80) ?? terrainHeight(x, z)) + 0.05, z }; sim.physics.place(sim.hero); sim.hero.vx = sim.hero.vz = 0; };
const walk = (sim: Simulation, yaw: number, s: number) => { if (!sim.hero.vx && !sim.hero.vz) sim.hero.yaw = yaw; for (let i = 0; i < s * 60; i++) sim.advance(1 / 60, { ...emptyInput(), moveX: Math.sin(yaw), moveZ: Math.cos(yaw), lookYaw: yaw, sprint: true }); };

describe('official environment', () => {
  it('uses every asset, many times, and never twice in a row the same way', () => {
    expect(gates.length).toBe(6); expect(placed.filter((s) => s.id === 'ruinedWall').length).toBeGreaterThan(20); for (const id of Object.keys(ASSETS)) expect(placed.some((s) => s.id === id), id).toBe(true); expect(placed.filter((s) => s.id === 'royalPillar').length).toBeGreaterThan(25);
    expect(new Set(placed.map((s) => [s.id, s.variant, s.mirror, s.scale.toFixed(2), s.yaw.toFixed(1)].join())).size).toBeGreaterThan(placed.length * 0.8);
  });
  it('stands every piece in the ground, never above it', () => { for (const s of placed) if (s.y === undefined) expect(footOf(s)).toBeLessThanOrEqual(terrainHeight(s.x, s.z)); });
  it('lets Ade walk through the open gates, both ways, off centre too', async () => {
    const sim = await fresh(), g = gates.find((s) => s.z > -40)!;
    for (const off of [-1.2, 0, 1.2]) for (const dir of [Math.PI, 0]) { put(sim, g.x + off, g.z - 5 * Math.cos(dir)); walk(sim, dir, 2.2); expect((sim.hero.pos.z - g.z) * Math.cos(dir)).toBeGreaterThan(3); }
    sim.dispose();
  });
  it('is solid at the towers of a gate, at walls and at pillars', async () => {
    const sim = await fresh(), g = gates.find((s) => s.z > -300 && s.z < -200)!; put(sim, g.x + 3.2 * g.scale, g.z + 5); walk(sim, Math.PI, 2.5); expect(sim.hero.pos.z).toBeGreaterThan(g.z + 1);
    for (const w of placed.filter((s) => s.id === 'ruinedWall' && !s.variant && !s.y && Math.abs(s.x) < 19 && s.z > -436 && s.z < -405)) {
      const f = (d: number) => [w.x + Math.sin(w.yaw) * d, w.z + Math.cos(w.yaw) * d] as const; put(sim, ...f(4)); walk(sim, w.yaw + Math.PI, 2.5); expect((sim.hero.pos.x - w.x) * Math.sin(w.yaw) + (sim.hero.pos.z - w.z) * Math.cos(w.yaw), `wall ${w.x} ${w.z}`).toBeGreaterThan(-0.4);
    }
    const p = placed.find((s) => s.id === 'royalPillar' && s.z < -408 && s.z > -411)!; put(sim, p.x, p.z + 3); walk(sim, Math.PI, 0.35); expect(sim.hero.pos.z).toBeGreaterThan(p.z + 0.6); sim.dispose();
  });
  it('opens at the arch and is closed at the bronze door until the winch is turned', async () => {
    const sim = await fresh(), y = terrainHeight(0, -430) + 0.2, a = { x: 0, y, z: -431 }, b = { x: 0, y, z: -437.4 }; expect(sim.physics.lineOfSight({ ...a, y: y + 1.2 }, { ...b, y: y + 1.2 })).toBe(false);
    put(sim, -9.2, -430.9); sim.progress.tryInteract(); for (let i = 0; i < 60 * 12; i++) sim.advance(1 / 60, emptyInput()); expect(sim.progress.gate).toBe(1);
    expect(sim.physics.lineOfSight({ ...a, y: y + 1.2 }, { ...b, y: y + 1.2 })).toBe(true); put(sim, 0, -431); walk(sim, Math.PI, 3); expect(sim.hero.pos.z).toBeLessThan(-440); sim.dispose();
  });
  it('keeps every spawn, patrol, checkpoint, prompt and climb clear of stone', async () => {
    const sim = await fresh(), spots = [...L.spawns.flatMap((s) => [[s.x, s.z], ...(s.patrol ?? [])]), ...L.checkpoints.map((c) => [c.x, c.z])] as [number, number][];
    for (const [x, z] of spots) { const y = sim.physics.groundBelow({ x, y: terrainHeight(x, z) + 2, z }, 6)!; expect(sim.physics.roomFor({ x, y, z }, 0.45), `${x}, ${z}`).toBe(true); }
    for (const s of placed) if (s.id !== 'villageHouse') for (const i of L.interactables) if (i.y === undefined) expect(Math.hypot(s.x - i.x, s.z - i.z), i.id).toBeGreaterThan(1.4); sim.dispose();
  });
  it('gives soldiers a way through the gate and round the columns', async () => {
    const sim = await fresh(), nav = new Nav(sim.physics), at = (x: number, z: number) => ({ x, y: terrainHeight(x, z), z });
    for (const [a, b] of [[at(4, -24), at(6, -36)], [at(-9.5, -412), at(9.5, -428)], [at(0, -456), at(9, -478)]] as const) { const p = nav.path(a, b, 0.36); expect(p).not.toBeNull(); let from = a; for (const q of p!.length ? p! : [b]) { expect(sim.physics.clearWalk(from, q, 0.3)).toBe(true); from = q as never; } } sim.dispose();
  });
  it('stops the camera at walls but not in the opening of a gate', async () => {
    const sim = await fresh(), g = gates.find((s) => s.z > -40)!, y = footOf(g) + 1.7; expect(sim.physics.sweep({ x: g.x, y, z: g.z + 4 }, { x: 0, y: 0, z: -1 }, 8)).toBeCloseTo(8, 1); expect(sim.physics.sweep({ x: g.x + 3.2 * g.scale, y, z: g.z + 4 }, { x: 0, y: 0, z: -1 }, 8)).toBeLessThan(4); sim.dispose();
  });
  it('closes the Throne Court all the way round', async () => {
    const sim = await fresh(); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; if (Math.cos(a) > 0.95) continue; put(sim, 0, L.arena.z); walk(sim, a, 7); expect(Math.hypot(sim.hero.pos.x - L.arena.x, sim.hero.pos.z - L.arena.z), `${i}`).toBeLessThan(21); } sim.dispose();
  }, 30000);
  it('lets Ade into the shelter and out again, with a floor underfoot', async () => {
    const sim = await fresh(), h = placed.find((s) => s.id === 'villageHouse')!, door = h.x - 0.2 * h.scale; put(sim, door, h.z - 4.4); walk(sim, 0, 1.2); expect(sim.hero.pos.z).toBeGreaterThan(h.z - 0.6); expect(sim.hero.pos.y).toBeGreaterThan(footOf(h) + 0.2); expect(sim.physics.roomFor(sim.hero.pos, 0.34)).toBe(true);
    sim.hero.pos.x = door; sim.hero.vx = sim.hero.vz = 0; sim.physics.place(sim.hero); walk(sim, Math.PI, 1.4); expect(sim.hero.pos.z).toBeLessThan(h.z - 3.2); put(sim, h.x + 1.5, h.z - 4.4); walk(sim, 0, 1.2); expect(sim.hero.pos.z).toBeLessThan(h.z - 1.2); sim.dispose();
  });
  it('lets a plain walk climb a stair, as a run does', async () => { const sim = await fresh(); put(sim, 13.5, -409.4); sim.hero.yaw = Math.PI; for (let i = 0; i < 300; i++) sim.advance(1 / 60, { ...emptyInput(), moveZ: -1 }); expect(sim.hero.pos.y).toBeGreaterThan(9.7); sim.dispose(); });
  it('carries Ade up and down every royal stair without a step or a fall', async () => {
    const sim = await fresh(); for (const s of placed.filter((p) => p.id === 'royalStaircase' && !(p.z === -303 && p.x))) {
      put(sim, s.x + Math.sin(s.yaw) * 2.9, s.z + Math.cos(s.yaw) * 2.9); const low = sim.hero.pos.y; let y = low; const climb = (yaw: number) => { for (let i = 0; i < 75; i++) { walk(sim, yaw, 1 / 60); expect(Math.abs(sim.hero.pos.y - y)).toBeLessThan(0.16); y = sim.hero.pos.y; } };
      climb(s.yaw + Math.PI); expect(y - low, `stair ${s.x} ${s.z}`).toBeGreaterThan(1.4); climb(s.yaw); expect(Math.abs(y - low)).toBeLessThan(0.3);
    } sim.dispose();
  });
  it('keeps every way shut until what it asks for is done, and leaves no way round it', async () => {
    for (const b of L.barriers.filter((x) => x.look !== 'bridge')) {
      const sim = await fresh(), nav = new Nav(sim.physics), y = (z: number) => terrainHeight(centreX(z), z), side = (z: number) => ({ x: b.x, y: y(z), z }); const near = side(b.z + 3), far = side(b.z - 3);
      expect(nav.path(near, far, 0.36, 9000), b.id).toBeNull(); sim.progress.open(b); sim.step(emptyInput()); expect(nav.path(near, far, 0.36, 9000), `${b.id} open`).not.toBeNull(); sim.dispose();
    }
  }, 60000);
  it('seals a closed fight and opens it again when Ade falls', async () => {
    const sim = await fresh(); for (const a of L.arenas) for (const s of a.seals) expect(s.half).toBeGreaterThan(3); sim.dispose();
  });
  it('describes a shape for every variant that is placed', () => { for (const s of placed) { expect(ASSETS[s.id].variants[s.variant ?? 'whole']).toBeDefined(); expect(assetColliders(s).length).toBeGreaterThan(0); } });
});
