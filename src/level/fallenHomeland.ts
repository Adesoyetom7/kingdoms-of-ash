import { centreX, terrainHeight } from './terrain';
import type { LevelDef, Structure, StructureOf } from './types';

/**
 * The Fallen Homeland, south to north (progress runs along -Z):
 *   z   10 .. -28   The Outer Field     arrival, golden grass, first soldier under the ruined gate
 *   z  -30 .. -55   Ashen Village       exploration, lore
 *   z  -55 .. -70   The Royal Market    awnings, two fights
 *   z  -78 .. -88   Ancestor shrine     checkpoint, view over the falls
 *   z  -90 .. -113  Broken Aqueduct     leap, narrow beam, climb
 *   z -114 .. -145  The Warfield        brute, winch
 *   z -146 .. -161  Palace stair
 *   z -161 .. -201  The Fallen Palace   Exiled Guardian
 */
const ARENA = { x: 0, z: -181, r: 16, sealZ: -161.4, sealHalfWidth: 4 };

type More = Partial<StructureOf<'asset'>>;
const gate = (x: number, z: number, scale: number, more: More = {}): Structure => ({ kind: 'asset', id: 'royalGate', x, z, yaw: 0, scale, ...more });
/** A stretch of official wall. Its decorated side faces `yaw`. */
const wall = (x: number, z: number, yaw: number, scale: number, more: More = {}): Structure => ({ kind: 'asset', id: 'ruinedWall', x, z, yaw, scale, ...more });
const half: More = { variant: 'half' }, turned: More = { mirror: true }, halfTurned: More = { variant: 'half', mirror: true };
const pillar = (x: number, z: number, scale: number, more: More = {}): Structure => ({ kind: 'asset', id: 'royalPillar', x, z, yaw: (x * 7.3 + z * 3.1) % 6.28, scale, ...more });
/** A pillar that has snapped: what still stands, and where the rest of it came down. */
const broken = (x: number, z: number, scale: number, fallX: number, fallZ: number, fallYaw: number): Structure[] => [pillar(x, z, scale, { variant: 'stump' }), pillar(fallX, fallZ, scale, { variant: 'top', lying: true, yaw: fallYaw, tone: 0.92 })];

/** The Throne Court: official walls in a ring, broken in different places, with the old columns standing inside them. */
const ring = (): Structure[] => {
  const out: Structure[] = [], N = 14, R = 20.4, forms: More[] = [{}, turned, { sunk: 0.7 }, halfTurned, { tone: 0.9 }, { mirror: true, sunk: 0.4 }, half];
  for (let i = 1; i < N; i++) {
    const a = (i / N) * Math.PI * 2, x = ARENA.x + Math.sin(a) * R, z = ARENA.z + Math.cos(a) * R; out.push({ kind: 'bound', x: ARENA.x + Math.sin(a) * (R - 0.6), z: ARENA.z + Math.cos(a) * (R - 0.6), yaw: a, len: 9.4, h: 9 });
    if (i === N / 2) continue; const f = forms[(i * 3) % forms.length]; out.push(wall(x, z, a + Math.PI + Math.sin(i * 5.1) * 0.06, 1.55 + 0.1 * Math.sin(i * 2.7), f));
    if (f.variant) out.push({ kind: 'rubble', x: ARENA.x + Math.sin(a + (f.mirror ? -0.1 : 0.1)) * R, z: ARENA.z + Math.cos(a + (f.mirror ? -0.1 : 0.1)) * R, r: 2.3 });
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2, x = ARENA.x + Math.sin(a) * 16, z = ARENA.z + Math.cos(a) * 16, b = a + 0.17;
    if ([2, 7, 9].includes(i)) out.push(...broken(x, z, 1.25, ARENA.x + Math.sin(b) * 16.9, ARENA.z + Math.cos(b) * 16.9, a + 1.3)); else out.push(pillar(x, z, 1.25, { lean: i === 4 ? 0.05 : 0, tone: 0.94 + 0.02 * (i % 4) }));
  }
  out.push(gate(0, ARENA.z - 20.2, 1.55), { kind: 'glow', x: 0, z: ARENA.z - 21, w: 5.6, h: 7.9 });
  for (const a of [0.62, 2.55, 3.73, 5.66]) out.push({ kind: 'brazier', x: Math.sin(a) * 14.2, z: ARENA.z + Math.cos(a) * 14.2, lit: true });
  return out;
};

const structures: Structure[] = [
  // --- Ash Road ---
  wall(-6.4, 17.6, Math.PI + 0.08, 1.25), wall(6.6, 17.9, Math.PI - 0.1, 1.25, half), pillar(-2.3, 17.2, 1.2), ...broken(2.4, 17.3, 1.2, 4.6, 15.2, 0.9), { kind: 'block', x: 0, y: 1, z: 19.6, w: 8, h: 3.4, d: 1.4, yaw: 0 },
  // The Fallen Gate: the first thing Ade sees, and the way into the village. Two columns with banners frame the walk up to it.
  gate(4.6, -29.4, 1.25, { yaw: 0.05 }), wall(-7.4, -29.4, 0.12, 1.3, turned), wall(15.2, -30.2, -0.14, 1.15, halfTurned), { kind: 'rubble', x: 12.6, z: -28.6, r: 1.3 },
  pillar(-1.4, -18.2, 1.35, { yaw: 0.2 }), ...broken(10.6, -18.6, 1.35, 12.6, -16.4, 0.7), { kind: 'brazier', x: 0.9, z: -26.2, lit: true }, { kind: 'brazier', x: 8.6, z: -26, lit: true },
  // What is left of the field wall, sinking into the bank.
  wall(-10.6, -8.8, Math.PI / 2 - 0.25, 1.05, { ...half, sunk: 0.5 }), wall(-12.4, 2.2, Math.PI / 2 + 0.12, 1.1, { sunk: 0.9, tone: 0.92 }), wall(-9.4, -22.4, 1.2, 0.95, { ...halfTurned, sunk: 0.35 }), pillar(-9.4, 6.4, 1, { variant: 'stump', sunk: 0.4 }),
  { kind: 'tree', x: -9.6, z: -2, h: 7.5, r: 0.75 },
  { kind: 'rubble', x: -2, z: 12.6, r: 2.2 }, { kind: 'rubble', x: 2.6, z: 12.4, r: 2.6 },
  { kind: 'stele', x: -3.3, z: 1, yaw: 0.35, h: 3.3, lean: 0.06 }, { kind: 'stele', x: 3.9, z: -2.5, yaw: -0.3, h: 3.0, lean: -0.16 },
  { kind: 'stele', x: -2.1, z: -14, yaw: 0.4, h: 3.4, lean: 0.02 }, { kind: 'stele', x: 7.5, z: -17, yaw: -0.5, h: 2.6, lean: 0.24 },
  { kind: 'tree', x: -5.4, z: -9.5, h: 8, r: 0.8 },
  { kind: 'cart', x: 5.0, z: -9.5, yaw: 0.8 }, { kind: 'pots', x: 3.6, z: -8.2, n: 4 },
  { kind: 'spears', x: -0.6, z: -11.2, n: 4 }, { kind: 'spears', x: 7.2, z: -22.5, n: 5 },
  { kind: 'ashfolk', x: 6.0, z: -11.4, yaw: 2.9, pose: 'cower' }, { kind: 'ashfolk', x: 0.4, z: -17.6, yaw: 0.2, pose: 'reach' },
  { kind: 'banner', x: -0.2, z: -19.2, yaw: 0.15, h: 5 }, { kind: 'banner', x: 9.3, z: -19.8, yaw: -0.15, h: 4.6 },
  { kind: 'rubble', x: -0.6, z: -21, r: 1.1 },
  // --- Village ---
  { kind: 'house', x: -6.8, z: -36, yaw: 1.1, r: 3.1, h: 2.9, ruin: 0.1, roof: 'whole' },
  { kind: 'house', x: 16.2, z: -37.5, yaw: -1.5, r: 3.4, h: 3.1, ruin: 0.35, roof: 'burnt' },
  { kind: 'house', x: -8.2, z: -47.5, yaw: 1.5, r: 3.5, h: 3.2, ruin: 0.12, roof: 'whole' },
  { kind: 'house', x: 17.6, z: -49.5, yaw: -1.9, r: 3.0, h: 2.9, ruin: 0.2, roof: 'whole' },
  { kind: 'stall', x: -6.4, z: -57.6, yaw: 1.45, w: 3.4 }, { kind: 'stall', x: -6.8, z: -62.4, yaw: 1.65, w: 3.6 }, { kind: 'house', x: -12, z: -60, yaw: 1.8, r: 3.0, h: 3.0, ruin: 0.15, roof: 'whole' },
  { kind: 'stall', x: 12.8, z: -61, yaw: -1.5, w: 3.6 }, { kind: 'stall', x: 11.6, z: -66, yaw: -1.2, w: 3.4 },
  { kind: 'drape', x: 3.2, z: -57.8, yaw: 0.08, len: 15.5, h: 5 }, { kind: 'drape', x: 2.6, z: -62.6, yaw: -0.1, len: 16, h: 5.2 }, { kind: 'drape', x: 2.4, z: -67.2, yaw: 0.05, len: 14, h: 4.8 },
  wall(17.8, -57, -1.5, 1.15, turned), ...broken(-8.6, -53.6, 1.05, -6.6, -52.4, 1.2),
  wall(12.2, -43.4, 0.15 + Math.PI, 0.72, { ...half, sunk: 0.3 }),
  wall(-2.6, -53.8, 0.5, 0.7, { ...halfTurned, sunk: 0.35 }),
  { kind: 'tree', x: 4.4, z: -45.5, h: 9.5, r: 1.15 },
  { kind: 'ashfolk', x: 6.6, z: -44.2, yaw: -2.2, pose: 'kneel' }, { kind: 'ashfolk', x: 2.5, z: -44.0, yaw: 2.3, pose: 'kneel' },
  { kind: 'ashfolk', x: 3.4, z: -47.6, yaw: 0.6, pose: 'cower' }, { kind: 'ashfolk', x: 6.3, z: -47.3, yaw: -0.7, pose: 'reach' },
  { kind: 'ashfolk', x: 15.0, z: -52.9, yaw: 2.0, pose: 'shield' }, { kind: 'ashfolk', x: 14.3, z: -53.5, yaw: 2.0, pose: 'cower' },
  { kind: 'ashfolk', x: -3.6, z: -65.4, yaw: 1.2, pose: 'stand' },
  { kind: 'cart', x: -1.6, z: -40.2, yaw: -0.5 }, { kind: 'pots', x: -3.6, z: -38.2, n: 5 }, { kind: 'pots', x: 13.8, z: -47.2, n: 6 },
  { kind: 'pots', x: 10.4, z: -58.6, n: 6 }, { kind: 'pots', x: -4.4, z: -60, n: 5 }, { kind: 'spears', x: 8.6, z: -55.2, n: 6 }, { kind: 'spears', x: -1.4, z: -64, n: 4 },
  { kind: 'fire', x: 16.2, z: -37.5, size: 1.4 }, { kind: 'brazier', x: 9.4, z: -63.4, lit: true }, { kind: 'brazier', x: -3.6, z: -55.2, lit: true }, { kind: 'fire', x: 9.6, z: -33.4, size: 0.6 },
  { kind: 'corruption', x: 10.2, z: -57.5, r: 2.4 }, { kind: 'corruption', x: -5.2, z: -52, r: 1.9 },
  { kind: 'rubble', x: 13.6, z: -40.0, r: 1.5 }, { kind: 'rubble', x: -5.0, z: -44.0, r: 1.2 }, { kind: 'rubble', x: 15.8, z: -60, r: 1.8 },
  { kind: 'banner', x: -2.6, z: -68.5, yaw: 0.1, h: 5 }, { kind: 'banner', x: 5.8, z: -68.5, yaw: -0.1, h: 5 },
  // --- Shrine ---
  { kind: 'tree', x: -6.6, z: -80.5, h: 8.5, r: 0.95 },
  { kind: 'stele', x: -5.8, z: -84.6, yaw: 0.9, h: 2.6, lean: 0.05 }, { kind: 'stele', x: -1.9, z: -85.6, yaw: 0.2, h: 2.2, lean: -0.05 },
  { kind: 'pots', x: -5.6, z: -78.6, n: 5 }, { kind: 'ashfolk', x: -2.2, z: -80.4, yaw: -2.4, pose: 'kneel' },
  { kind: 'rubble', x: 6.2, z: -83, r: 1.6 },
  // --- Broken Aqueduct --- (deck tops: near 3.2, middle 3.0, far ledge 3.0, far bank 5.2)
  { kind: 'block', x: 0, y: 0.7, z: -89.4, w: 13, h: 5, d: 2.6, yaw: 0 },
  { kind: 'block', x: 0, y: 2.7, z: -93.6, w: 3.6, h: 1, d: 6.2, yaw: 0 }, { kind: 'block', x: 0, y: -6, z: -94.6, w: 2.4, h: 16.4, d: 2.2, yaw: 0 },
  { kind: 'block', x: 0.2, y: 2.5, z: -102.7, w: 3.4, h: 1, d: 5, yaw: 0 }, { kind: 'block', x: 0.2, y: -6.2, z: -102.7, w: 2.4, h: 16.4, d: 2.4, yaw: 0 },
  { kind: 'block', x: 0.9, y: 2.72, z: -107.4, w: 1.05, h: 0.56, d: 5.2, yaw: 0 },
  { kind: 'block', x: 0.6, y: -4.2, z: -111.2, w: 4.6, h: 14.4, d: 2.7, yaw: 0 },
  { kind: 'block', x: 0, y: -1.4, z: -113.9, w: 21, h: 13.2, d: 2.8, yaw: 0 },
  // Two tiers of the old aqueduct still stand in the gorge.
  { kind: 'arch', x: -11, z: -94.4, yaw: 1.5708, span: 5.2, pier: 1.3, h: 24, thick: 1.7, ruin: 0.06, y: -15.5 },
  { kind: 'arch', x: -11, z: -102.2, yaw: 1.5708, span: 5.2, pier: 1.3, h: 24, thick: 1.7, ruin: 0.35, y: -15.5 },
  { kind: 'arch', x: -11, z: -110, yaw: 1.5708, span: 5.2, pier: 1.3, h: 23, thick: 1.7, ruin: 0.12, y: -15.5 },
  { kind: 'arch', x: 13, z: -94.4, yaw: 1.5708, span: 5.2, pier: 1.3, h: 22, thick: 1.7, ruin: 0.4, y: -15.5 },
  { kind: 'arch', x: 13, z: -110, yaw: 1.5708, span: 5.2, pier: 1.3, h: 23, thick: 1.7, ruin: 0.2, y: -15.5 },
  pillar(-4.6, -87.2, 0.95), pillar(4.6, -87.2, 0.95, { variant: 'stump' }),
  // --- The Warfield ---
  { kind: 'banner', x: -8.6, z: -118.5, yaw: 0.3, h: 5.6 }, { kind: 'banner', x: 9.2, z: -118, yaw: -0.25, h: 5 }, { kind: 'banner', x: 13.2, z: -127.5, yaw: -0.6, h: 5.6 }, { kind: 'banner', x: 12.8, z: -137, yaw: -0.8, h: 5.4 }, { kind: 'banner', x: -14.4, z: -138.5, yaw: 0.8, h: 5.4 }, 
  { kind: 'fire', x: -13.6, z: -130, size: 1.4 }, { kind: 'fire', x: 13.8, z: -131, size: 1.2 }, { kind: 'spears', x: 9.4, z: -125.5, n: 8 }, { kind: 'spears', x: -10.8, z: -122, n: 7 }, { kind: 'spears', x: 2.4, z: -140.6, n: 5 }, { kind: 'cart', x: -11.6, z: -127, yaw: 0.5 },
  // The royal courtyard. A paved way runs from the ledge to the gate between columns that once held its roof; walls close it on both sides.
  wall(-9.4, -117.4, 0.5, 1.15, half), wall(10.6, -117.2, -0.45, 1.1, halfTurned),
  pillar(-5.8, -119.4, 1.3), pillar(5.8, -119.8, 1.3, { lean: 0.035 }), ...broken(-6.2, -126.2, 1.2, -8.9, -127.6, 1.9), pillar(6.4, -126.6, 1.2), pillar(-6.4, -133.4, 1.2, { lean: -0.03 }), ...broken(6.3, -133.6, 1.2, 8.8, -135.2, 0.35), pillar(-6.1, -139.6, 1.3), pillar(6.1, -139.8, 1.3),
  wall(-16.6, -122.4, Math.PI / 2 - 0.1, 1.3), wall(-17.2, -130.6, Math.PI / 2 + 0.08, 1.35, { ...halfTurned, tone: 0.92 }), wall(-17, -139, Math.PI / 2, 1.3, { sunk: 0.35 }),
  wall(16.8, -122.8, -Math.PI / 2 + 0.1, 1.3, turned), wall(17.2, -131.2, -Math.PI / 2 - 0.06, 1.35, { sunk: 0.5, tone: 0.93 }), wall(17, -139.4, -Math.PI / 2, 1.3, half),
  // A small covered walk against the west wall, down to its last columns.
  pillar(-12.4, -122.6, 0.95), ...broken(-12.6, -128.6, 0.95, -14.2, -130.2, 0.3), pillar(-12.3, -134.6, 0.95, { lean: 0.06 }),
  { kind: 'ashfolk', x: -4.8, z: -142.8, yaw: 0, pose: 'shield' }, { kind: 'ashfolk', x: -3.4, z: -143.3, yaw: 0.1, pose: 'shield' },
  { kind: 'ashfolk', x: 3.6, z: -143.2, yaw: -0.1, pose: 'shield' }, { kind: 'ashfolk', x: 5.0, z: -142.6, yaw: 0, pose: 'cower' },
  { kind: 'spears', x: 5.6, z: -119.5, n: 6 }, { kind: 'spears', x: -6.5, z: -136, n: 6 }, { kind: 'cart', x: 9, z: -140, yaw: 2.4 },
  { kind: 'corruption', x: 4.5, z: -128, r: 3 }, { kind: 'corruption', x: -11.5, z: -134, r: 2.2 },
  { kind: 'brazier', x: -4, z: -140.8, lit: true }, { kind: 'brazier', x: 4, z: -140.8, lit: true }, { kind: 'fire', x: 9.2, z: -140.4, size: 0.9 },
  { kind: 'rubble', x: 13, z: -137, r: 2 }, { kind: 'rubble', x: -13.5, z: -126, r: 1.7 },
  // --- Palace wall and processional way ---
  gate(0, -144.6, 1.4), wall(-12, -145.6, 0.05, 1.6), wall(12, -145.8, -0.05, 1.6, turned), wall(-20.8, -144.6, 0.3, 1.5, { sunk: 0.4 }), wall(20.8, -144.8, -0.3, 1.5, { mirror: true, sunk: 0.6 }),
  wall(-5.9, -151, Math.PI / 2, 1.65, { y: 5.4 }), wall(5.9, -151, -Math.PI / 2, 1.65, { y: 5.4, mirror: true }), wall(-5.9, -158.4, Math.PI / 2, 1.6, { ...halfTurned, y: 8.2 }), wall(5.9, -158.2, -Math.PI / 2, 1.6, { ...half, y: 8.2 }),
  { kind: 'bound', x: -5, z: -154, yaw: Math.PI / 2, len: 16, h: 14 }, { kind: 'bound', x: 5, z: -154, yaw: Math.PI / 2, len: 16, h: 14 },
  pillar(-4.4, -161.4, 1.25), pillar(4.4, -161.4, 1.25),
  { kind: 'banner', x: -4.4, z: -151, yaw: Math.PI / 2, h: 5 }, { kind: 'banner', x: 4.4, z: -151, yaw: -Math.PI / 2, h: 5 },
  { kind: 'banner', x: -4.4, z: -157, yaw: Math.PI / 2, h: 5 }, { kind: 'banner', x: 4.4, z: -157, yaw: -Math.PI / 2, h: 5 },
  { kind: 'stairs', x: 0, z: -147.2, w: 9.6, n: 27, run: 0.4 },
  // --- Throne Court ---
  ...ring(),
  { kind: 'throne', x: 0, z: -195.2 },
  { kind: 'corruption', x: 0, z: -192, r: 3.4 }, { kind: 'corruption', x: -9, z: -186, r: 2.2 }, { kind: 'corruption', x: 9.5, z: -177, r: 2 },
  { kind: 'spears', x: -10.6, z: -174, n: 7 }, { kind: 'spears', x: 11.2, z: -188, n: 6 },
  { kind: 'ashfolk', x: -6.4, z: -193.4, yaw: 0.6, pose: 'kneel' }, { kind: 'ashfolk', x: 6.4, z: -193.4, yaw: -0.6, pose: 'kneel' },
];

const at = (x: number, z: number, up = 0) => ({ x, y: terrainHeight(x, z) + up, z });

export const FALLEN_HOMELAND: LevelDef = {
  id: 'fallen-homeland',
  start: 'road',
  structures,
  arena: ARENA,
  gate: { x: 0, z: -145.7, width: 5.2, height: 7.3, openTime: 4.6 },
  checkpoints: [
    { id: 'road', x: 0, z: 8, yaw: Math.PI },
    { id: 'shrine', x: -1.8, z: -82.2, yaw: Math.PI },
    { id: 'court', x: 0, z: -152, yaw: Math.PI },
  ],
  spawns: [
    { id: 'road-1', kind: 'soldier', x: centreX(-26), z: -26.5, yaw: Math.PI, behaviour: 'kneel' },
    { id: 'village-1', kind: 'soldier', x: 8, z: -50, yaw: 0, behaviour: 'patrol', patrol: [[8.5, -40.5], [9.5, -52], [1.5, -56], [0.5, -49]] },
    { id: 'village-2', kind: 'soldier', x: 2, z: -63.5, yaw: 0.3, behaviour: 'idle' },
    { id: 'village-3', kind: 'soldier', x: 5.6, z: -65, yaw: -0.3, behaviour: 'idle' },
    { id: 'village-4', kind: 'soldier', x: 4, z: -67.5, yaw: 0, behaviour: 'idle' },
    { id: 'yard-1', kind: 'soldier', x: -3.4, z: -124, yaw: 0.2, behaviour: 'patrol', patrol: [[-3.6, -121.5], [3.8, -122], [3.6, -127], [-3.6, -127]] },
    { id: 'yard-brute', kind: 'brute', x: 1, z: -134, yaw: 0, behaviour: 'idle' },
    { id: 'guardian', kind: 'guardian', x: 0, z: -186.5, yaw: 0, behaviour: 'kneel' },
  ],
  interactables: [
    { id: 'shrine', kind: 'shrine', x: -3.6, z: -82.6, radius: 2.5, prompt: 'Kneel at the ancestor shrine' },
    { id: 'lore-plaque', kind: 'lore', x: 13.2, z: -52.6, radius: 2.4, prompt: 'Read the bronze plaque', loreId: 'plaque' },
    { id: 'lore-tree', kind: 'lore', x: 4.4, z: -47.4, radius: 1.9, prompt: 'Touch the council tree', loreId: 'tree' },
    { id: 'winch', kind: 'winch', x: -9.4, z: -142.6, radius: 2.3, prompt: 'Turn the gate winch' },
  ],
  links: [
    { id: 'leap', kind: 'leap', from: { x: 0, y: 3.2, z: -96.2 }, to: { x: 0.2, y: 3.0, z: -100.9 }, prompt: 'Leap the gap', promptBack: 'Leap back' },
    { id: 'climb', kind: 'climb', from: { x: 0.6, y: 3.0, z: -111.9 }, to: { x: 0.6, y: 5.2, z: -113.3 }, prompt: 'Climb', promptBack: 'Drop down' },
  ],
  triggers: [
    { id: 't-start', minX: -20, maxX: 20, minZ: 4, maxZ: 20, actions: [{ type: 'objective', text: 'Cross the Outer Field' }, { type: 'say', lines: 'arrival' }] },
    { id: 't-road', minX: -20, maxX: 20, minZ: -14, maxZ: -7, actions: [{ type: 'say', lines: 'ashfolk' }] },
    { id: 't-first', minX: -20, maxX: 20, minZ: -22, maxZ: -16, actions: [{ type: 'say', lines: 'firstEnemy' }, { type: 'hint', text: 'fight' }] },
    { id: 't-village', minX: -30, maxX: 30, minZ: -36, maxZ: -31, actions: [{ type: 'place', title: 'The Ashen Village', subtitle: 'Below the Fallen Palace' }, { type: 'objective', text: 'Search the village for a way to the palace' }, { type: 'say', lines: 'village' }] },
    { id: 't-parry', minX: -30, maxX: 30, minZ: -60, maxZ: -46, actions: [{ type: 'hint', text: 'parry' }, { type: 'place', title: 'The Royal Market', subtitle: 'Where the kingdom once traded' }] },
    { id: 't-shrine', minX: -12, maxX: 12, minZ: -84, maxZ: -74, actions: [{ type: 'objective', text: 'Cross the Broken Aqueduct' }, { type: 'say', lines: 'shrineNear' }] },
    { id: 't-causeway', minX: -8, maxX: 8, minZ: -92, maxZ: -88, actions: [{ type: 'say', lines: 'causeway' }] },
    { id: 't-yard', minX: -20, maxX: 20, minZ: -119, maxZ: -114, actions: [{ type: 'place', title: 'The Warfield', subtitle: 'Before the Bronze Gate' }, { type: 'objective', text: 'Open the Bronze Gate' }, { type: 'say', lines: 'yard' }, { type: 'hint', text: 'brute' }] },
    { id: 't-procession', minX: -6, maxX: 6, minZ: -153, maxZ: -149, actions: [{ type: 'checkpoint', id: 'court' }, { type: 'objective', text: 'Enter the Throne Court' }, { type: 'say', lines: 'procession' }] },
    { id: 't-court', minX: -8, maxX: 8, minZ: -172, maxZ: -166.5, actions: [{ type: 'cutscene', id: 'guardian-intro' }, { type: 'objective', text: 'Face the Exiled Guardian' }] },
  ],
  cutscenes: [
    { id: 'opening', shots: [
      { from: at(3.5, -30, 13), to: at(2.5, -6, 4.4), look: at(0, -170, 14), lookTo: at(1, -60, 6), duration: 6.5 },
    ] },
    { id: 'gate', shots: [{ from: at(-3.4, -135.5, 1.5), to: at(-2.6, -134.6, 1.9), look: at(0, -146, 3.0), lookTo: at(0, -146, 4.4), duration: 4.2 }], lines: 'gateOpen' },
    { id: 'guardian-intro', wakes: 'guardian', lines: 'guardianIntro', nameCard: 'guardian', shots: [
      { from: { x: 0.2, y: 11.4, z: -172 }, to: { x: 0.2, y: 11, z: -176.5 }, look: { x: 0, y: 11, z: -186.5 }, lookTo: { x: 0, y: 10.7, z: -186.5 }, duration: 5.2 },
      { from: { x: 1.7, y: 10, z: -184.0 }, to: { x: 1.1, y: 10.4, z: -183.6 }, look: { x: 0, y: 10.7, z: -186.5 }, lookTo: { x: 0, y: 11.4, z: -186.5 }, duration: 4.0 },
    ] },
  ],
};
