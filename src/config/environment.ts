/**
 * The official environment assets, and everything the game needs to know about each one. To add a new asset:
 * put its optimized GLB in public/models/private, describe it here, and place it in the level with `{ kind: 'asset', id: ... }`.
 * Sizes are the asset's own metres, before `scale`. +Z is the decorated front. No imports here: Node tools read this file.
 */
export type AssetId = 'royalGate' | 'ruinedWall' | 'royalPillar';
/** Solid parts: [x, z, y from, y to, half width, half depth], or a round one with a single radius. */
export interface Proxy { x: number; z: number; from: number; to: number; hx: number; hz?: number }
export interface AssetDef {
  url: string;
  /** Metres from the camera at which each lighter mesh takes over, at scale 1. Bigger pieces switch later. */
  lod: readonly number[];
  /** Radius around the origin that must be free of grass, and that the ground darkens under. */
  foot: { hx: number; hz: number };
  /** Named shapes in the file. `whole` is the untouched asset; the others are the same asset, broken. */
  variants: Record<string, { solid: readonly Proxy[]; radius: number; centre: number }>;
  /** What to build from the older kit when the file is not there, as it is not in a public copy of the project. */
  standIn: 'arch' | 'wall' | 'pillar';
}

const pylon = (s: 1 | -1): Proxy[] => [
  { x: s * 3.16, z: -0.21, from: 0, to: 8, hx: 0.98, hz: 1.52 }, // tower and buttress
  { x: s * 1.95, z: -0.28, from: 0, to: 4.4, hx: 0.26, hz: 0.58 }, // inner jamb
  { x: s * 4.6, z: -0.1, from: 0, to: 6.4, hx: 0.6, hz: 0.85 }, // outer wing
  { x: s * 5.45, z: -0.1, from: 0, to: 1.1, hx: 0.4, hz: 0.4 }, // fallen stones
  { x: s * 1.45, z: -0.28, from: 4.1, to: 5.4, hx: 0.45, hz: 0.6 }, // shoulder of the arch
];
export const ASSETS: Record<AssetId, AssetDef> = {
  royalGate: {
    url: 'models/private/royal-gate.glb', lod: [26], foot: { hx: 5.6, hz: 1.7 }, standIn: 'arch',
    // Nothing solid between the jambs: the way through is 3.3 m wide and 5 m high, times the scale it is placed at.
    variants: { whole: { solid: [...pylon(-1), ...pylon(1), { x: 0, z: -0.2, from: 5, to: 7.6, hx: 2.3, hz: 0.9 }], radius: 7.5, centre: 4 } },
  },
  ruinedWall: {
    url: 'models/private/ruined-wall.glb', lod: [13], foot: { hx: 3, hz: 1 }, standIn: 'wall',
    variants: {
      whole: { radius: 3.6, centre: 1.7, solid: [{ x: -2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: 2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: 0, z: -0.36, from: 0, to: 2.4, hx: 2.1, hz: 0.42 }, { x: 0, z: 0.35, from: 0, to: 0.3, hx: 2.2, hz: 0.35 }] },
      half: { radius: 3.4, centre: 1.7, solid: [{ x: -2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: -1.1, z: -0.36, from: 0, to: 2.4, hx: 1, hz: 0.42 }, { x: 0.15, z: -0.36, from: 0, to: 1, hx: 0.4, hz: 0.42 }, { x: -1, z: 0.35, from: 0, to: 0.3, hx: 1.2, hz: 0.35 }] },
    },
  },
  royalPillar: {
    url: 'models/private/royal-pillar.glb', lod: [12, 30], foot: { hx: 0.8, hz: 0.8 }, standIn: 'pillar',
    variants: {
      whole: { radius: 2.8, centre: 2.5, solid: [{ x: 0, z: 0, from: 0, to: 1.2, hx: 0.74 }, { x: 0, z: 0, from: 1.2, to: 5, hx: 0.54 }] },
      stump: { radius: 1.7, centre: 1.2, solid: [{ x: 0, z: 0, from: 0, to: 1.2, hx: 0.74 }, { x: 0, z: 0, from: 1.2, to: 2.5, hx: 0.54 }] },
      top: { radius: 1.9, centre: 3.6, solid: [{ x: 0, z: 0, from: 2.2, to: 5, hx: 0.54 }] },
    },
  },
};
/** The fallen part of a pillar lies on its side: this is the point of it that rests on the ground, and how thick it is there. */
export const LYING = { middle: 3.6, half: 1.4, thick: 0.52 } as const;
