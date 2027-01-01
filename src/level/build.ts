import { centreX, dropAt, pathHalfWidth, terrainHeight } from './terrain';
import type { Barrier, Checkpoint, Cutscene, Interactable, Objective, Spawn, Structure, StructureOf, Target, Trigger, Arena } from './types';

/** One stretch of the chapter. The level is these, one after another. */
export interface Act {
  structures: Structure[]; spawns?: Spawn[]; triggers?: Trigger[]; objectives?: Objective[]; interactables?: Interactable[]; checkpoints?: Checkpoint[];
  barriers?: Barrier[]; targets?: Target[]; arenas?: Arena[]; cutscenes?: Cutscene[]; cover?: { x: number; z: number; r: number }[];
}

type Id = StructureOf<'asset'>['id'];
export type More = Partial<StructureOf<'asset'>>;
export const at = (x: number, z: number, up = 0) => ({ x, y: terrainHeight(x, z) + up, z });
export const put = (id: Id, x: number, z: number, yaw: number, scale: number, more: More = {}): Structure => ({ kind: 'asset', id, x, z, yaw, scale, ...more });
export const gate = (x: number, z: number, scale: number, more: More = {}) => put('royalGate', x, z, 0, scale, more);
/** A stretch of official wall. Its decorated side faces `yaw`. */
export const wall = (x: number, z: number, yaw: number, scale: number, more: More = {}) => put('ruinedWall', x, z, yaw, scale, more);
export const half: More = { variant: 'half' }, turned: More = { mirror: true }, halfTurned: More = { variant: 'half', mirror: true };
export const pillar = (x: number, z: number, scale: number, more: More = {}) => put('royalPillar', x, z, (x * 7.3 + z * 3.1) % 6.28, scale, more);
/** A pillar that has snapped: what still stands, and where the rest of it came down. */
export const broken = (x: number, z: number, scale: number, fallX: number, fallZ: number, fallYaw: number): Structure[] => [pillar(x, z, scale, { variant: 'stump' }), pillar(fallX, fallZ, scale, { variant: 'top', lying: true, yaw: fallYaw, tone: 0.92 })];
export const debris = (x: number, z: number, scale: number, yaw = (x * 5.1 + z * 2.3) % 6.28): Structure => put('debris', x, z, yaw, scale, { sunk: 0.05 * scale, mirror: Math.round(x + z) % 2 === 0, tone: 0.94 + 0.04 * (Math.round(Math.abs(x)) % 3) });
export const fire = (x: number, z: number, scale = 0.95, more: More = {}) => put('royalBrazier', x, z, (x * 3.7) % 6.28, scale, more);
export const fallen = (x: number, z: number, yaw: number, scale = 1, more: More = {}) => put('fallenBanner', x, z, yaw, scale, more);
export const statue = (x: number, z: number, yaw: number, scale: number, more: More = {}) => put('warriorStatue', x, z, yaw, scale, more);
export const home = (x: number, z: number, yaw: number, scale: number, more: More = {}) => put('villageHouse', x, z, yaw, scale, more);
/** Somebody the Ash took where they were. */
export const ash = (x: number, z: number, yaw: number, pose: StructureOf<'ashfolk'>['pose']): Structure => ({ kind: 'ashfolk', x, z, yaw, pose });

/** How far one official stair climbs at the scale used for raised ground. */
const STAIR = { scale: 1.36, rise: 2.02, reach: 1.72 } as const;
/** Top of a raised floor standing on the ground at this spot. */
export const deckTop = (x: number, z: number) => terrainHeight(x, z) + STAIR.rise - 0.05;
/** A raised stone floor, faced with official wall where nobody climbs, and with an official stair on each of the named sides. */
export function deck(x: number, z: number, w: number, d: number, stairs: ('n' | 's' | 'e' | 'w')[], top = deckTop(x, z), off = 0): Structure[] {
  const out: Structure[] = [{ kind: 'block', x, y: top - 1.9, z, w, h: 3.8, d, yaw: 0 }], y = top - STAIR.rise;
  const side = { s: [x + off, z + d / 2 + STAIR.reach, 0], n: [x + off, z - d / 2 - STAIR.reach, Math.PI], e: [x + w / 2 + STAIR.reach, z + off, Math.PI / 2], w: [x - w / 2 - STAIR.reach, z + off, -Math.PI / 2] } as const;
  for (const k of stairs) { const [sx, sz, yaw] = side[k]; out.push(put('royalStaircase', sx, sz, yaw, STAIR.scale, { y, mirror: k === 'n' })); }
  return out;
}

export const joinActs = (acts: Act[]) => { const all = <K extends keyof Act>(k: K) => acts.flatMap((a) => (a[k] ?? []) as unknown[]) as NonNullable<Act[K]>; return { structures: all('structures'), spawns: all('spawns'), triggers: all('triggers'), objectives: all('objectives'), interactables: all('interactables'), checkpoints: all('checkpoints'), barriers: all('barriers'), targets: all('targets'), arenas: all('arenas'), cutscenes: all('cutscenes'), cover: all('cover') }; };

/** The end of the walkable ground: unseen, part of the way up the banks on both sides, so that nobody scrambles over the hills and round the story. The cliff has a rail of its own. */
export function edges(from = 20, to = -446, step = 4, up = 3.2): Structure[] {
  const out: Structure[] = [], at = (z: number, side: number) => ({ x: centreX(z) + side * (pathHalfWidth(z) + up), z });
  for (let z = from; z > to; z -= step) for (const side of [-1, 1]) {
    if (side > 0 && Math.max(dropAt(z), dropAt(z - step)) > 0.3) continue;
    const a = at(z, side), b = at(z - step, side), dx = b.x - a.x, dz = b.z - a.z; out.push({ kind: 'bound', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(-dz, dx), len: Math.hypot(dx, dz) + 0.5, h: 14 });
  }
  return out;
}
