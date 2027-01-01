import { terrainHeight } from './terrain';
import type { LevelDef, Structure, StructureOf } from './types';

/**
 * The Fallen Homeland, south to north (progress runs along -Z):
 *   z   16 .. -28   The shelter and the Outer Field    Ade wakes with nothing; one guard to meet with bare hands
 *   z  -30 .. -56   Ashen Village       the hunter's bow, then a guard alone: the first quiet kill, and his blade
 *   z  -56 .. -70   The Royal Market    two or three guards; past them unseen, or through them
 *   z  -76 .. -89   Ancestral shrine    the Oathkeeper; the corruption on the causeway burns away
 *   z  -90 .. -113  Broken Aqueduct     leap, narrow beam, climb
 *   z -114 .. -145  The Warfield        courtyard with a raised walk; three guards, winch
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

type Id = StructureOf<'asset'>['id'];
const put = (id: Id, x: number, z: number, yaw: number, scale: number, more: More = {}): Structure => ({ kind: 'asset', id, x, z, yaw, scale, ...more });
const debris = (x: number, z: number, scale: number, yaw = (x * 5.1 + z * 2.3) % 6.28): Structure => put('debris', x, z, yaw, scale, { sunk: 0.05 * scale, mirror: Math.round(x + z) % 2 === 0, tone: 0.94 + 0.04 * (Math.round(Math.abs(x)) % 3) });
const fire = (x: number, z: number, scale = 0.95, more: More = {}): Structure => put('royalBrazier', x, z, (x * 3.7) % 6.28, scale, more);
const fallen = (x: number, z: number, yaw: number, scale = 1, more: More = {}): Structure => put('fallenBanner', x, z, yaw, scale, more);
const statue = (x: number, z: number, yaw: number, scale: number, more: More = {}): Structure => put('warriorStatue', x, z, yaw, scale, more);
const home = (x: number, z: number, yaw: number, scale: number, more: More = {}): Structure => put('villageHouse', x, z, yaw, scale, more);

/** The Throne Court: official walls in a ring, broken in different places, with the old columns standing inside them. */
const ring = (): Structure[] => {
  const out: Structure[] = [], N = 14, R = 20.4, forms: More[] = [{}, turned, { sunk: 0.7 }, halfTurned, { tone: 0.9 }, { mirror: true, sunk: 0.4 }, half];
  for (let i = 1; i < N; i++) {
    const a = (i / N) * Math.PI * 2, x = ARENA.x + Math.sin(a) * R, z = ARENA.z + Math.cos(a) * R; out.push({ kind: 'bound', x: ARENA.x + Math.sin(a) * (R - 0.6), z: ARENA.z + Math.cos(a) * (R - 0.6), yaw: a, len: 9.4, h: 9 });
    if (i === N / 2) continue; const f = forms[(i * 3) % forms.length]; out.push(wall(x, z, a + Math.PI + Math.sin(i * 5.1) * 0.06, 1.55 + 0.1 * Math.sin(i * 2.7), f));
    if (f.variant) for (const o of [0.07, 0.15]) out.push(debris(ARENA.x + Math.sin(a + (f.mirror ? -o : o)) * (R - 0.4), ARENA.z + Math.cos(a + (f.mirror ? -o : o)) * (R - 0.4), 1.9 - o * 3));
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2, x = ARENA.x + Math.sin(a) * 16, z = ARENA.z + Math.cos(a) * 16, b = a + 0.17;
    if ([2, 7, 9].includes(i)) out.push(...broken(x, z, 1.25, ARENA.x + Math.sin(b) * 16.9, ARENA.z + Math.cos(b) * 16.9, a + 1.3)); else out.push(pillar(x, z, 1.25, { lean: i === 4 ? 0.05 : 0, tone: 0.94 + 0.02 * (i % 4) }));
  }
  out.push(gate(0, ARENA.z - 20.2, 1.55), { kind: 'glow', x: 0, z: ARENA.z - 21, w: 5.6, h: 7.9 });
  for (const a of [0.62, 2.55, 3.73, 5.66]) out.push(fire(Math.sin(a) * 14.2, ARENA.z + Math.cos(a) * 14.2, 1.15));
  return out;
};

/** Top of the raised walk in the courtyard. */
const WALK = { top: 7.45 } as const;
/** The dais of the shrine: its top, and where the altar and the stair stand on it. */
const DAIS = { x: -5, top: 5, front: -81.1, back: -88.1 } as const;

const structures: Structure[] = [
  // --- The shelter --- Ade wakes in what is left of a house, with more of the settlement sinking into the bank around it.
  home(-1.5, 13.6, Math.PI, 1.35), home(7.6, 9.2, Math.PI + 0.9, 1.2, { mirror: true, sunk: 0.35, tone: 0.9 }), home(-10.4, 8.4, 1.9, 1.15, { sunk: 0.8, tone: 0.86 }),
  wall(-7.6, 17.8, Math.PI + 0.08, 1.25), wall(6.6, 17.9, Math.PI - 0.1, 1.25, half), { kind: 'block', x: 0, y: 1, z: 19.6, w: 8, h: 3.4, d: 1.4, yaw: 0 },
  debris(1.9, 15.4, 1.3), debris(3.6, 12.8, 1.1), debris(-5.9, 10.9, 1.5), { kind: 'pots', x: 1.9, z: 10.6, n: 4 }, { kind: 'cart', x: 4.6, z: 5.2, yaw: 2.4 }, { kind: 'fire', x: -4.5, z: 7.6, size: 0.6 },
  // The Fallen Gate: the first thing Ade sees, and the way into the village. Two columns frame the walk up to it.
  gate(4.6, -29.4, 1.25, { yaw: 0.05 }), wall(-7.4, -29.4, 0.12, 1.3, turned), wall(15.2, -30.2, -0.14, 1.15, halfTurned), debris(12.4, -28.2, 1.7), debris(-3, -27.6, 1.4),
  pillar(-1.4, -18.2, 1.35, { yaw: 0.2 }), ...broken(10.6, -18.6, 1.35, 12.6, -16.4, 0.7), fire(0.7, -26, 1), fire(8.7, -25.8, 1, { cold: true }),
  // What is left of the field wall, sinking into the bank.
  wall(-10.6, -8.8, Math.PI / 2 - 0.25, 1.05, { ...half, sunk: 0.5 }), wall(-12.4, 0.6, Math.PI / 2 + 0.12, 1.1, { sunk: 0.9, tone: 0.92 }), wall(-9.4, -22.4, 1.2, 0.95, { ...halfTurned, sunk: 0.35 }),
  statue(-5.6, -3.4, 0.75, 0.95, { lean: 0.13, sunk: 0.45, tone: 0.9 }), { kind: 'tree', x: -9.4, z: -14.6, h: 8, r: 0.8 },
  { kind: 'spears', x: -0.9, z: -11.6, n: 4 }, { kind: 'spears', x: 7.4, z: -22.5, n: 5 }, fallen(8.9, -12.2, -0.8, 1), fallen(-3.6, -20.6, 0.5, 0.95),
  { kind: 'ashfolk', x: 6.2, z: -3.6, yaw: 2.9, pose: 'cower' }, { kind: 'ashfolk', x: 5.3, z: -5, yaw: 3.3, pose: 'reach' }, { kind: 'ashfolk', x: -0.2, z: -16.8, yaw: 0.2, pose: 'reach' },
  { kind: 'banner', x: 9.3, z: -19.8, yaw: -0.15, h: 4.6 }, debris(-1, -21.4, 1.2), debris(8, -9, 1.3),
  // --- Village --- Empty houses on both sides of the road, a broken wall and low cover between them.
  home(-7.4, -36.4, 1.15, 1.35), home(17, -38.2, -1.45, 1.4, { mirror: true, tone: 0.92 }), home(-10, -48.2, 1.6, 1.4, { mirror: true, tone: 0.95 }), home(18.2, -50, -1.75, 1.3, { tone: 0.88, sunk: 0.1 }), home(-12.6, -60.4, 1.8, 1.35, { tone: 0.93 }),
  wall(11.6, -43.2, 0.15 + Math.PI, 0.8, { ...half, sunk: 0.25 }), wall(-3.4, -52.6, 0.45, 0.8, { ...halfTurned, sunk: 0.3 }), wall(17.8, -58, -1.5, 1.15, turned), ...broken(-7.8, -54.4, 1.05, -6, -56.2, 1.2), wall(10.8, -56.2, 0.1, 0.75, { ...half, sunk: 0.3 }),
  { kind: 'tree', x: -4.4, z: -46, h: 9.5, r: 1.1 }, { kind: 'ashfolk', x: -2.2, z: -44.6, yaw: -2.0, pose: 'kneel' }, { kind: 'ashfolk', x: -3.2, z: -48.4, yaw: -0.5, pose: 'kneel' }, { kind: 'ashfolk', x: -2, z: -47.4, yaw: -1.1, pose: 'cower' },
  { kind: 'ashfolk', x: 15.0, z: -52.9, yaw: 2.0, pose: 'shield' }, { kind: 'ashfolk', x: 14.3, z: -53.5, yaw: 2.0, pose: 'cower' },
  { kind: 'ashfolk', x: -1.4, z: -38.4, yaw: 0.5, pose: 'kneel' }, { kind: 'fire', x: -2.9, z: -36.9, size: 0.7 }, // the hunter, still beside his bow
  { kind: 'cart', x: 11.2, z: -35, yaw: -0.5 }, { kind: 'pots', x: -3.8, z: -39.6, n: 5 }, { kind: 'pots', x: 14, z: -47.2, n: 6 }, debris(13.4, -40.4, 1.6), debris(-4.6, -42.2, 1.2), debris(9.6, -48.6, 1.1),
  // --- Market ---
  { kind: 'stall', x: -6.6, z: -62.4, yaw: 1.65, w: 3.6 }, { kind: 'stall', x: 12.8, z: -61, yaw: -1.5, w: 3.6 }, { kind: 'stall', x: 11.6, z: -66, yaw: -1.2, w: 3.4 },
  { kind: 'drape', x: 3.2, z: -58.6, yaw: 0.08, len: 15.5, h: 5 }, { kind: 'drape', x: 2.4, z: -66.6, yaw: 0.05, len: 14, h: 4.8 },
  { kind: 'ashfolk', x: -3.6, z: -66.4, yaw: 1.2, pose: 'stand' }, { kind: 'pots', x: 10.2, z: -59.2, n: 6 }, { kind: 'pots', x: -4.4, z: -60, n: 5 }, { kind: 'spears', x: -1.4, z: -64.4, n: 4 },
  fire(9, -63.6), fire(-4, -57.8, 0.95, { cold: true }), { kind: 'corruption', x: 12.6, z: -55.4, r: 2 }, { kind: 'corruption', x: -8.6, z: -66.8, r: 1.9 }, debris(15.4, -63, 1.7), debris(-1.2, -60.6, 1.1),
  { kind: 'banner', x: -11.4, z: -72.6, yaw: 0.3, h: 5 }, fallen(5.6, -71, -0.35, 1.1),
  // --- Ancestral shrine --- A stone dais climbed by the royal stair: altar, old gate behind it, columns, fires, two stone ancestors at its foot.
  { kind: 'block', x: DAIS.x, y: DAIS.top - 1.9, z: (DAIS.front + DAIS.back) / 2, w: 10.6, h: 3.8, d: DAIS.front - DAIS.back, yaw: 0 }, put('royalStaircase', DAIS.x, DAIS.front + 1.72, 0, 1.36, { y: DAIS.top - 2.02 }),
  put('ancestralShrine', DAIS.x, -85.1, 0, 1.2, { y: DAIS.top - 0.02 }), gate(DAIS.x, -87.3, 0.82, { y: DAIS.top - 0.05 }),
  pillar(-9.5, -82, 0.9, { y: DAIS.top - 0.05 }), pillar(-0.5, -82, 0.9, { y: DAIS.top - 0.05, variant: 'stump' }), statue(-9.5, -79.4, 0.12, 1.05), statue(-0.5, -79.4, -0.12, 1.05),
  fire(-7.7, -82.1, 0.85, { y: DAIS.top - 0.02 }), fire(-2.3, -82.1, 0.85, { y: DAIS.top - 0.02 }), fallen(-12, -80.6, 0.5, 1.05), fallen(1.5, -84.4, 1.3, 1), debris(1.9, -81.6, 1.2), debris(-11.8, -83.4, 1.5),
  { kind: 'tree', x: -14.6, z: -77.6, h: 9, r: 0.95 }, { kind: 'ashfolk', x: -7.6, z: -75.8, yaw: 3.0, pose: 'kneel' }, { kind: 'ashfolk', x: -2.6, z: -75.6, yaw: 3.3, pose: 'kneel' }, { kind: 'pots', x: -8.2, z: -77.6, n: 4 }, debris(6.8, -77, 1.5),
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
  pillar(4.9, -87.2, 0.95, { variant: 'stump' }),
  // --- The Warfield --- The royal courtyard. A paved way runs from the ledge to the gate between columns that once held its roof; walls close it on both sides.
  { kind: 'banner', x: -8.6, z: -118.5, yaw: 0.3, h: 5.6 }, { kind: 'banner', x: 9.2, z: -118, yaw: -0.25, h: 5 }, { kind: 'banner', x: -14.4, z: -138.5, yaw: 0.8, h: 5.4 }, fallen(9.4, -139.8, -0.7, 1.15), fallen(-9.6, -121.2, 1.1, 1.1),
  { kind: 'spears', x: 9, z: -127.4, n: 8 }, { kind: 'spears', x: -10.8, z: -125.4, n: 7 }, { kind: 'spears', x: 2.4, z: -140.6, n: 5 }, { kind: 'cart', x: -14, z: -127.4, yaw: 0.5 },
  wall(-9.4, -117.4, 0.5, 1.15, half), wall(10.6, -117.2, -0.45, 1.1, halfTurned),
  pillar(-5.8, -119.4, 1.3), pillar(5.8, -119.8, 1.3, { lean: 0.035 }), ...broken(-6.2, -126.2, 1.2, -8.9, -127.6, 1.9), pillar(6.4, -126.6, 1.2), pillar(-6.4, -133.4, 1.2, { lean: -0.03 }), ...broken(6.3, -133.6, 1.2, 8.6, -135.4, 0.35), pillar(-6.1, -139.6, 1.3), pillar(6.1, -139.8, 1.3),
  wall(-16.6, -122.4, Math.PI / 2 - 0.1, 1.3), wall(-17.2, -130.6, Math.PI / 2 + 0.08, 1.35, { ...halfTurned, tone: 0.92 }), wall(-17, -139, Math.PI / 2, 1.3, { sunk: 0.35 }),
  wall(17.4, -122.8, -Math.PI / 2 + 0.1, 1.3, turned), wall(17.4, -131.2, -Math.PI / 2 - 0.06, 1.35, { sunk: 0.2, tone: 0.93 }), wall(17.4, -139.4, -Math.PI / 2, 1.3, half),
  // The raised walk along the east wall: a stair at each end, and a way past the yard for someone who keeps low.
  { kind: 'block', x: 13.5, y: WALK.top - 1.9, z: -130, w: 4.3, h: 3.8, d: 12, yaw: 0 }, put('royalStaircase', 13.5, -122.28, 0, 1.36, { y: WALK.top - 2.02 }), put('royalStaircase', 13.5, -137.72, Math.PI, 1.36, { y: WALK.top - 2.02, mirror: true }),
  pillar(11.9, -126.6, 0.8, { y: WALK.top - 0.05, variant: 'stump' }), pillar(11.9, -133.4, 0.8, { y: WALK.top - 0.05 }), put('debris', 14.9, -129.4, 0.4, 1.1, { y: WALK.top - 0.03 }),
  // A small covered walk against the west wall, down to its last columns, with one of the old kings between them.
  pillar(-12.4, -122.6, 0.95), statue(-13.4, -131.4, Math.PI / 2, 1.35), pillar(-12.3, -136, 0.95, { lean: 0.06 }),
  { kind: 'ashfolk', x: -4.8, z: -142.8, yaw: 0, pose: 'shield' }, { kind: 'ashfolk', x: -3.4, z: -143.3, yaw: 0.1, pose: 'shield' }, { kind: 'ashfolk', x: 3.6, z: -143.2, yaw: -0.1, pose: 'shield' }, { kind: 'ashfolk', x: 5.0, z: -142.6, yaw: 0, pose: 'cower' },
  { kind: 'corruption', x: 9.6, z: -131.4, r: 2 }, { kind: 'corruption', x: -11.5, z: -139.6, r: 1.8 }, debris(-9.4, -124, 1.5), debris(-14, -125, 1.7), debris(9.2, -123.4, 1.3), debris(-8.4, -136.4, 1.2),
  fire(-4, -140.6, 1.05), fire(4, -140.6, 1.05), fire(-9.8, -130.2, 1),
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
  { kind: 'throne', x: 0, z: -195.2 }, statue(-6.4, -195.6, 0.25, 1.5), statue(6.4, -195.6, -0.25, 1.5), fallen(-12.4, -170.8, 0.9, 1.2), fallen(12.8, -171.6, -0.8, 1.1),
  { kind: 'corruption', x: 0, z: -192, r: 3.4 }, { kind: 'corruption', x: -9, z: -186, r: 2.2 }, { kind: 'corruption', x: 9.5, z: -177, r: 2 },
  { kind: 'spears', x: -10.6, z: -174, n: 7 }, { kind: 'spears', x: 11.2, z: -188, n: 6 },
  { kind: 'ashfolk', x: -5.6, z: -191.4, yaw: 0.6, pose: 'kneel' }, { kind: 'ashfolk', x: 5.6, z: -191.4, yaw: -0.6, pose: 'kneel' },
];

const at = (x: number, z: number, up = 0) => ({ x, y: terrainHeight(x, z) + up, z });

export const FALLEN_HOMELAND: LevelDef = {
  id: 'fallen-homeland',
  start: 'road',
  structures,
  arena: ARENA,
  gate: { x: 0, z: -145.7, width: 5.2, height: 7.3, openTime: 4.6 },
  ward: { x: 0, y: 3.1, z: -92, w: 5.4, h: 3.4, opens: 'oathkeeper' },
  checkpoints: [
    { id: 'road', x: -1.8, z: 8.4, yaw: Math.PI },
    { id: 'village', x: 3.4, z: -34.4, yaw: Math.PI },
    { id: 'shrine', x: -5, z: -76.6, yaw: Math.PI },
    { id: 'court', x: 0, z: -152, yaw: Math.PI },
  ],
  // Tall thorn and reed beside the road. Crouched in it, Ade is not seen until someone is almost on top of him.
  cover: [{ x: 0.2, z: -8.2, r: 1.7 }, { x: 6.6, z: -16.4, r: 1.6 }, { x: 1.2, z: -42.4, r: 1.7 }, { x: 7.6, z: -45.4, r: 1.8 }, { x: 2.2, z: -49, r: 1.6 }, { x: -1.6, z: -57.2, r: 1.7 }, { x: 7.2, z: -60.4, r: 1.7 }, { x: -7.6, z: -69.6, r: 1.6 }, { x: -8.8, z: -122.8, r: 1.5 }, { x: 9, z: -120.6, r: 1.6 }],
  spawns: [
    { id: 'road-1', kind: 'soldier', x: 2.6, z: -14.5, yaw: Math.PI, behaviour: 'kneel', hp: 70 },
    { id: 'village-1', kind: 'soldier', x: 5.2, z: -53.6, yaw: Math.PI, behaviour: 'idle' },
    { id: 'market-1', kind: 'soldier', x: 6, z: -64.4, yaw: 0.4, behaviour: 'patrol', patrol: [[6.2, -62], [0.6, -62.4], [0.4, -68], [6.4, -68]] },
    { id: 'market-2', kind: 'soldier', x: -1, z: -68.4, yaw: 2.6, behaviour: 'idle' },
    { id: 'yard-1', kind: 'soldier', x: -3.4, z: -124, yaw: 0.2, behaviour: 'patrol', patrol: [[-3.6, -122.5], [3.8, -123], [3.6, -128], [-3.6, -128]] },
    { id: 'yard-2', kind: 'soldier', x: 2.2, z: -136.4, yaw: 0.1, behaviour: 'idle' },
    { id: 'yard-3', kind: 'soldier', x: -8.6, z: -133.4, yaw: 1.2, behaviour: 'patrol', patrol: [[-9.4, -134], [-2.6, -137.4]] },
    { id: 'guardian', kind: 'guardian', x: 0, z: -186.5, yaw: 0, behaviour: 'kneel' },
  ],
  interactables: [
    { id: 'bow', kind: 'pickup', gives: 'bow', x: 0.1, z: -37.2, yaw: 0.6, radius: 1.9, prompt: 'Take the hunter\'s bow', then: [{ type: 'objective', text: 'Find the guard who stands alone' }, { type: 'say', lines: 'bow' }, { type: 'hint', text: 'bow' }] },
    { id: 'blade', kind: 'pickup', gives: 'ashboundBlade', from: 'village-1', x: 5.2, z: -53.6, radius: 2, prompt: 'Take the Ashbound Blade', then: [{ type: 'objective', text: 'Get through the market to the ancestral shrine' }, { type: 'say', lines: 'blade' }, { type: 'hint', text: 'fight' }] },
    { id: 'oathkeeper', kind: 'altar', gives: 'oathkeeper', x: DAIS.x, z: -83.3, y: DAIS.top, yaw: 0, radius: 2.2, prompt: 'Take up the Oathkeeper', then: [{ type: 'checkpoint', id: 'shrine' }, { type: 'objective', text: 'Cross the Broken Aqueduct' }, { type: 'cutscene', id: 'oathkeeper' }, { type: 'hint', text: 'awakening' }] },
    { id: 'shrine', kind: 'shrine', x: DAIS.x, z: -83.6, y: DAIS.top, radius: 2.3, prompt: 'Kneel before the ancestors' },
    { id: 'lore-plaque', kind: 'lore', x: 13.2, z: -51.2, radius: 2.4, prompt: 'Read the bronze plaque', loreId: 'plaque' },
    { id: 'lore-tree', kind: 'lore', x: -3, z: -45.2, radius: 1.9, prompt: 'Touch the council tree', loreId: 'tree' },
    { id: 'winch', kind: 'winch', x: -9.4, z: -142.6, radius: 2.3, prompt: 'Turn the gate winch' },
  ],
  links: [
    { id: 'leap', kind: 'leap', from: { x: 0, y: 3.2, z: -96.2 }, to: { x: 0.2, y: 3.0, z: -100.9 }, prompt: 'Leap the gap', promptBack: 'Leap back' },
    { id: 'climb', kind: 'climb', from: { x: 0.6, y: 3.0, z: -111.9 }, to: { x: 0.6, y: 5.2, z: -113.3 }, prompt: 'Climb', promptBack: 'Drop down' },
  ],
  triggers: [
    { id: 't-start', minX: -20, maxX: 20, minZ: 4, maxZ: 20, actions: [{ type: 'objective', text: 'Leave the shelter' }, { type: 'hint', text: 'move' }] },
    { id: 't-field', minX: -20, maxX: 20, minZ: -6, maxZ: 3.5, actions: [{ type: 'say', lines: 'ashfolk' }, { type: 'objective', text: 'Cross the Outer Field' }] },
    { id: 't-first', minX: -20, maxX: 20, minZ: -12, maxZ: -6, actions: [{ type: 'say', lines: 'firstEnemy' }, { type: 'hint', text: 'fists' }] },
    { id: 't-village', minX: -30, maxX: 30, minZ: -38, maxZ: -31, actions: [{ type: 'checkpoint', id: 'village' }, { type: 'place', title: 'The Ashen Village', subtitle: 'Below the Fallen Palace' }, { type: 'objective', text: 'Search the village for a weapon' }, { type: 'say', lines: 'village' }] },
    { id: 't-stealth', minX: -30, maxX: 30, minZ: -47, maxZ: -40.5, actions: [{ type: 'say', lines: 'alone' }, { type: 'hint', text: 'stealth' }] },
    { id: 't-market', minX: -30, maxX: 30, minZ: -62, maxZ: -56.5, actions: [{ type: 'place', title: 'The Royal Market', subtitle: 'Where the kingdom once traded' }, { type: 'hint', text: 'parry' }] },
    { id: 't-shrine', minX: -14, maxX: 14, minZ: -79, maxZ: -73, actions: [{ type: 'place', title: 'The Ancestral Shrine', subtitle: 'Where the first oath was sworn' }, { type: 'objective', text: 'Climb to the altar' }, { type: 'say', lines: 'shrineNear' }] },
    { id: 't-causeway', minX: -8, maxX: 8, minZ: -99, maxZ: -93, actions: [{ type: 'say', lines: 'causeway' }] },
    { id: 't-yard', minX: -20, maxX: 20, minZ: -119, maxZ: -114, actions: [{ type: 'place', title: 'The Warfield', subtitle: 'Before the Bronze Gate' }, { type: 'objective', text: 'Open the Bronze Gate' }, { type: 'say', lines: 'yard' }, { type: 'hint', text: 'group' }] },
    { id: 't-procession', minX: -6, maxX: 6, minZ: -153, maxZ: -149, actions: [{ type: 'checkpoint', id: 'court' }, { type: 'objective', text: 'Enter the Throne Court' }, { type: 'say', lines: 'procession' }] },
    { id: 't-court', minX: -8, maxX: 8, minZ: -172, maxZ: -166.5, actions: [{ type: 'cutscene', id: 'guardian-intro' }, { type: 'objective', text: 'Face the Exiled Guardian' }] },
  ],
  cutscenes: [
    { id: 'opening', shots: [
      { from: at(3.5, -30, 13), to: at(2.5, -6, 4.4), look: at(0, -170, 14), lookTo: at(1, -60, 6), duration: 6.5 },
    ] },
    { id: 'oathkeeper', shots: [{ from: { x: -2.6, y: 6.1, z: -79.6 }, to: { x: -4.2, y: 6.6, z: -80.2 }, look: { x: -5, y: 6.1, z: -83.6 }, lookTo: { x: -5, y: 6.6, z: -84 }, duration: 5 }], lines: 'oathkeeper' },
    { id: 'gate', shots: [{ from: at(-3.4, -135.5, 1.5), to: at(-2.6, -134.6, 1.9), look: at(0, -146, 3.0), lookTo: at(0, -146, 4.4), duration: 4.2 }], lines: 'gateOpen' },
    { id: 'guardian-intro', wakes: 'guardian', lines: 'guardianIntro', nameCard: 'guardian', shots: [
      { from: { x: 0.2, y: 11.4, z: -172 }, to: { x: 0.2, y: 11, z: -176.5 }, look: { x: 0, y: 11, z: -186.5 }, lookTo: { x: 0, y: 10.7, z: -186.5 }, duration: 5.2 },
      { from: { x: 1.7, y: 10, z: -184.0 }, to: { x: 1.1, y: 10.4, z: -183.6 }, look: { x: 0, y: 10.7, z: -186.5 }, lookTo: { x: 0, y: 11.4, z: -186.5 }, duration: 4.0 },
    ] },
  ],
};
