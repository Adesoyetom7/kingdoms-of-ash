/**
 * Weapons are separate models that hang from a bone; none is ever part of Ade's mesh. Everything about how one is held,
 * where it cuts and how it glows is here. The training ground has sliders for `hand` that print the values to paste back.
 * No imports, so Node tools can read it. After changing `points` or `hand`, run `npm run bake:blade`.
 */
export type V3 = [number, number, number];
export interface SocketSpec {
  /** Bone name as in the file. The loader's renaming ("mixamorig:RightHand" becomes "mixamorigRightHand") is handled for you. */
  bone: string;
  /** Where the grip sits, in metres from the bone, in the bone's own axes. */
  position: V3;
  /** Directions of the blade and of its flat side in the bone's axes. */
  blade: V3; flat: V3;
  /** Extra turn in degrees about the weapon's own axes (wide axis, flat axis, blade), for fine fitting. */
  turn?: V3;
  scale?: number;
}
export interface WeaponSpec {
  url: string; name: string;
  /** Used when the file is missing, as it is in the public repository. */
  standIn?: WeaponId;
  /** Attachment points in the model's own coordinates: middle of the handle, where the edge starts, where it ends, and which way the flat faces. */
  points: { grip: V3; bladeBase: V3; bladeTip: V3; flat: V3 };
  hand: SocketSpec;
  /** Where it rests when put away. Used by draw and sheathe, once those clips exist. */
  sheath: SocketSpec;
  /** Half thickness of the edge for hit tests, and a little unseen reach, so blows that look close enough count. */
  thickness: number; reach: number;
  /** Brightness of the engravings: at rest, on a powerful blow, after a perfect dodge, and while a power is awake. */
  glow: { rest: number; heavy: number; focus: number; awake: number };
}
const hand: Omit<SocketSpec, 'position'> = { bone: 'mixamorig:RightHand', blade: [0.72, 0.1, -0.68], flat: [0, -1, 0] };
const back: SocketSpec = { bone: 'mixamorig:Spine2', position: [-0.16, 0.24, -0.2], blade: [0.5, -0.86, 0], flat: [0, 0, -1] };
export type WeaponId = 'oathkeeper' | 'temporary';
export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  /** The official sword: 0.95 m, modelled around its own middle with the tip downward. */
  oathkeeper: {
    url: 'models/private/oathkeeper.glb', name: 'The Oathkeeper', standIn: 'temporary',
    points: { grip: [0, 0.315, 0], bladeBase: [0, 0.13, 0], bladeTip: [0, -0.475, 0], flat: [0, 0, 1] },
    hand: { ...hand, position: [0.022, 0.098, 0.024] }, sheath: back,
    thickness: 0.15, reach: 0.35, glow: { rest: 0.15, heavy: 2.2, focus: 3, awake: 7 },
  },
  temporary: {
    url: 'models/ade-oathkeeper.glb', name: 'The Oathkeeper',
    points: { grip: [0, 0, 0], bladeBase: [0, 0, 0.2], bladeTip: [0, 0, 0.97], flat: [0, 1, 0] },
    hand: { ...hand, position: [0.022, 0.098, 0.024] }, sheath: back,
    thickness: 0.15, reach: 0.3, glow: { rest: 0.9, heavy: 1.3, focus: 1.7, awake: 3.2 },
  },
};
/** Start and end of the edge, measured from the middle of the handle. */
export const edgeOf = (s: WeaponSpec): [number, number] => { const { grip: g, bladeBase: b, bladeTip: t } = s.points, d = (a: V3) => Math.hypot(a[0] - g[0], a[1] - g[1], a[2] - g[2]); return [d(b), d(t)]; };
