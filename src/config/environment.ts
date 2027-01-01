/**
 * The official environment assets, and everything the game needs to know about each one. To add a new asset:
 * put its optimized GLB in public/models/private, describe it here, and place it in the level with `{ kind: 'asset', id: ... }`.
 * Sizes are the asset's own metres, before `scale`. +Z is the decorated front. No imports here: Node tools read this file.
 */
export type AssetId = 'royalGate' | 'ruinedWall' | 'royalPillar' | 'ancestralShrine' | 'warriorStatue' | 'villageHouse' | 'royalStaircase' | 'royalBrazier' | 'fallenBanner' | 'debris';
/** Solid parts: a box of half width and half depth, or a round one with a single radius. With `rise`, `to` is the height at the front and the top slopes up by `rise` to the back: a stair becomes one smooth ramp. */
export interface Proxy { x: number; z: number; from: number; to: number; hx: number; hz?: number; rise?: number }
export interface AssetDef {
  url: string;
  /** Metres from the camera at which each lighter mesh takes over, at scale 1. Bigger pieces switch later. */
  lod: readonly number[];
  /** Radius around the origin that must be free of grass, and that the ground darkens under. */
  foot: { hx: number; hz: number };
  /** Named shapes in the file. `whole` is the untouched asset; the others are the same asset, broken. */
  variants: Record<string, { solid: readonly Proxy[]; radius: number; centre: number }>;
  /** What to build from the older kit when the file is not there, as it is not in a public copy of the project. */
  standIn: 'arch' | 'wall' | 'pillar' | 'house' | 'steps' | 'brazier' | 'banner' | 'rubble' | 'stele';
  /** Where a fire burns in it, and how big. */
  flame?: { y: number; size: number };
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
    url: 'models/private/royal-gate.glb', lod: [20], foot: { hx: 5.6, hz: 1.7 }, standIn: 'arch',
    // Nothing solid between the jambs: the way through is 3.3 m wide and 5 m high, times the scale it is placed at.
    variants: { whole: { solid: [...pylon(-1), ...pylon(1), { x: 0, z: -0.2, from: 5, to: 7.6, hx: 2.3, hz: 0.9 }], radius: 7.5, centre: 4 } },
  },
  ruinedWall: {
    url: 'models/private/ruined-wall.glb', lod: [9], foot: { hx: 3, hz: 1 }, standIn: 'wall',
    variants: {
      whole: { radius: 3.6, centre: 1.7, solid: [{ x: -2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: 2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: 0, z: -0.36, from: 0, to: 2.4, hx: 2.1, hz: 0.42 }, { x: 0, z: 0.35, from: 0, to: 0.3, hx: 2.2, hz: 0.35 }] },
      half: { radius: 3.4, centre: 1.7, solid: [{ x: -2.5, z: -0.36, from: 0, to: 3.4, hx: 0.5, hz: 0.6 }, { x: -1.1, z: -0.36, from: 0, to: 2.4, hx: 1, hz: 0.42 }, { x: 0.15, z: -0.36, from: 0, to: 1, hx: 0.4, hz: 0.42 }, { x: -1, z: 0.35, from: 0, to: 0.3, hx: 1.2, hz: 0.35 }] },
    },
  },
  royalPillar: {
    url: 'models/private/royal-pillar.glb', lod: [9, 24], foot: { hx: 0.8, hz: 0.8 }, standIn: 'pillar',
    variants: {
      whole: { radius: 2.8, centre: 2.5, solid: [{ x: 0, z: 0, from: 0, to: 1.2, hx: 0.74 }, { x: 0, z: 0, from: 1.2, to: 5, hx: 0.54 }] },
      stump: { radius: 1.7, centre: 1.2, solid: [{ x: 0, z: 0, from: 0, to: 1.2, hx: 0.74 }, { x: 0, z: 0, from: 1.2, to: 2.5, hx: 0.54 }] },
      top: { radius: 1.9, centre: 3.6, solid: [{ x: 0, z: 0, from: 2.2, to: 5, hx: 0.54 }] },
    },
  },
  // Altar of the ancestors. Steps and sun cloth at the front; the slab is waist high, so nobody walks on it.
  ancestralShrine: {
    url: 'models/private/ancestral-shrine.glb', lod: [14], foot: { hx: 1.25, hz: 1 }, standIn: 'stele',
    variants: { whole: { radius: 1.9, centre: 0.7, solid: [{ x: 0, z: -0.3, from: 0, to: 1.26, hx: 1.2, hz: 0.76 }, { x: 0, z: 0.62, from: 0, to: 0.18, hx: 0.8, hz: 0.2 }] } },
  },
  warriorStatue: {
    url: 'models/private/warrior-statue.glb', lod: [12, 30], foot: { hx: 0.9, hz: 0.75 }, standIn: 'pillar',
    variants: { whole: { radius: 2.5, centre: 2.2, solid: [{ x: 0, z: 0, from: 0, to: 0.62, hx: 0.85, hz: 0.75 }, { x: 0, z: 0, from: 0.62, to: 4.4, hx: 0.62, hz: 0.45 }] } },
  },
  // Half roofed, half open to the sky. The doorway is 0.85 m wide before `scale`: place it at 1.3 or more where Ade should go in.
  villageHouse: {
    url: 'models/private/village-house.glb', lod: [16, 40], foot: { hx: 2.1, hz: 1.7 }, standIn: 'house',
    variants: { whole: { radius: 3.3, centre: 1.8, solid: [
      { x: 0, z: -0.05, from: 0, to: 0.19, hx: 1.9, hz: 1.45 }, { x: 0.2, z: 1.66, from: 0, to: 0, hx: 0.5, hz: 0.28, rise: 0.19 }, // floor, and the sill
      { x: -1.66, z: -0.1, from: 0, to: 2.6, hx: 0.17, hz: 1.45 }, { x: 1.72, z: -0.1, from: 0, to: 2.2, hx: 0.1, hz: 1.45 }, { x: 0, z: -1.5, from: 0, to: 2.4, hx: 1.8, hz: 0.16 },
      { x: -0.94, z: 1.27, from: 0, to: 2.4, hx: 0.88, hz: 0.1 }, { x: 1.18, z: 1.27, from: 0, to: 2.2, hx: 0.66, hz: 0.1 }, // either side of the door
      { x: 0.2, z: 1.27, from: 1.95, to: 2.4, hx: 0.5, hz: 0.1 }, { x: -1, z: 0, from: 2.6, to: 3.3, hx: 1, hz: 1.4 }, // lintel, roof
    ] } },
  },
  // Climbs 1.48 m towards the back. Feet follow one smooth slope, never the single treads.
  royalStaircase: {
    url: 'models/private/royal-staircase.glb', lod: [14], foot: { hx: 1.5, hz: 1.3 }, standIn: 'steps',
    variants: { whole: { radius: 2.2, centre: 0.9, solid: [
      { x: 0, z: 0.33, from: 0, to: 0, hx: 1.3, hz: 1, rise: 1.48 }, { x: 0, z: -0.98, from: 0, to: 1.48, hx: 1.3, hz: 0.33 },
      { x: -1.38, z: -0.1, from: 0, to: 1.3, hx: 0.13, hz: 0.9 }, { x: 1.38, z: -0.1, from: 0, to: 1.3, hx: 0.13, hz: 0.9 }, { x: -1.38, z: -1.1, from: 0, to: 2, hx: 0.13, hz: 0.2 }, { x: 1.38, z: -1.1, from: 0, to: 2, hx: 0.13, hz: 0.2 },
    ] } },
  },
  royalBrazier: {
    url: 'models/private/royal-brazier.glb', lod: [9], foot: { hx: 0.4, hz: 0.4 }, standIn: 'brazier', flame: { y: 0.92, size: 0.62 },
    variants: { whole: { radius: 0.9, centre: 0.6, solid: [{ x: 0, z: 0, from: 0, to: 1.13, hx: 0.5 }] } },
  },
  fallenBanner: {
    url: 'models/private/fallen-banner.glb', lod: [10], foot: { hx: 0.9, hz: 0.5 }, standIn: 'banner',
    variants: { whole: { radius: 2.2, centre: 1.7, solid: [{ x: 0, z: -0.1, from: 0, to: 1.4, hx: 0.4 }] } },
  },
  debris: {
    url: 'models/private/debris.glb', lod: [7, 18], foot: { hx: 0.65, hz: 0.55 }, standIn: 'rubble',
    variants: { whole: { radius: 0.95, centre: 0.3, solid: [{ x: 0, z: 0, from: 0, to: 0.5, hx: 0.48, hz: 0.4 }] } },
  },
};
/** The fallen part of a pillar lies on its side: this is the point of it that rests on the ground, and how thick it is there. */
export const LYING = { middle: 3.6, half: 1.4, thick: 0.52 } as const;
