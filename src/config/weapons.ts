/**
 * Weapons and shields are separate models that hang from a bone; none is ever part of a body's mesh. Everything about how one is held,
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
  /** Where the other hand closes, for a weapon held in both: metres along it from the first hand, towards the point. */
  second?: number;
  /** Half thickness of the edge for hit tests, and a little unseen reach, so blows that look close enough count. */
  thickness: number; reach: number;
  /** Brightness of the engravings: at rest, on a powerful blow, after a perfect dodge, and while a power is awake. */
  glow: { rest: number; heavy: number; focus: number; awake: number; /** At rest, once the ancestors have woken it. */ blessed?: number };
}
const hand: Omit<SocketSpec, 'position'> = { bone: 'mixamorig:RightHand', blade: [0.72, 0.1, -0.68], flat: [0, -1, 0] };
const back: SocketSpec = { bone: 'mixamorig:Spine2', position: [-0.15, 0.3, -0.2], blade: [0.42, -0.9, 0], flat: [0, 0, -1] };
export type WeaponId = 'oathkeeper' | 'temporary' | 'ashboundBlade' | 'fallenSunShield' | 'ashbreakerMaul' | 'crownslayer';
/** What Ade can hold. Loaded with Ade; the rest load with the soldiers. */
export const HERO_WEAPONS: WeaponId[] = ['oathkeeper', 'temporary', 'ashboundBlade'];
/** The soldiers' shield hangs from the forearm, not the fist, so it follows the arm that braces it. */
const forearm: SocketSpec = { bone: 'mixamorig:LeftForeArm', position: [0, 0.17, -0.06], blade: [0, 0, -1], flat: [0, 1, 0] };
export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  /** The official sword: 0.95 m, modelled around its own middle with the tip downward. */
  oathkeeper: {
    url: 'models/private/oathkeeper.glb', name: 'The Oathkeeper', standIn: 'temporary',
    points: { grip: [0, 0.315, 0], bladeBase: [0, 0.13, 0], bladeTip: [0, -0.475, 0], flat: [0, 0, 1] },
    hand: { ...hand, position: [0.022, 0.098, 0.024] }, sheath: back,
    thickness: 0.15, reach: 0.35, glow: { rest: 0.15, heavy: 2.2, focus: 3, awake: 7, blessed: 1.5 },
  },
  temporary: {
    url: 'models/ade-oathkeeper.glb', name: 'The Oathkeeper',
    points: { grip: [0, 0, 0], bladeBase: [0, 0, 0.2], bladeTip: [0, 0, 0.97], flat: [0, 1, 0] },
    hand: { ...hand, position: [0.022, 0.098, 0.024] }, sheath: back,
    thickness: 0.15, reach: 0.3, glow: { rest: 0.9, heavy: 1.3, focus: 1.7, awake: 3.2 },
  },
  /** The soldiers' sword: 0.85 m, modelled like Oathkeeper around its own middle with the tip downward. */
  ashboundBlade: {
    url: 'models/private/ashbound-blade.glb', name: 'Ashbound Blade',
    points: { grip: [0, 0.295, 0], bladeBase: [0, 0.12, 0], bladeTip: [0, -0.425, 0], flat: [0, 0, 1] },
    hand: { ...hand, position: [0.022, 0.098, 0.024] }, sheath: back,
    thickness: 0.12, reach: 0.22, glow: { rest: 1.1, heavy: 2.6, focus: 1.1, awake: 1.1 },
  },
  /** For a shield, `blade` is the way its face looks and `flat` is its upper edge. `grip` is where the arm lies against its back. */
  fallenSunShield: {
    url: 'models/private/fallen-sun-shield.glb', name: 'Fallen Sun Shield',
    points: { grip: [0, 0, -0.052], bladeBase: [0, 0, -0.052], bladeTip: [0, 0, 0.052], flat: [0, 1, 0] },
    hand: forearm, sheath: back,
    thickness: 0, reach: 0, glow: { rest: 0.9, heavy: 1.6, focus: 0.9, awake: 0.9 },
  },
  /** The Brute's hammer: 1.7 m, modelled around its middle. Held in both hands; `second` is where the left one closes, in metres along the haft from the right. */
  ashbreakerMaul: {
    url: 'models/private/ashbreaker-maul.glb', name: 'Ashbreaker Maul',
    points: { grip: [0, -0.42, 0], bladeBase: [0, 0.42, 0], bladeTip: [0, 0.85, 0], flat: [0, 0, 1] },
    hand: { ...hand, position: [0.03, 0.12, 0.03] }, sheath: back, second: -0.34,
    thickness: 0.26, reach: 0.12, glow: { rest: 0.9, heavy: 2.4, focus: 0.9, awake: 0.9 },
  },
  /** The Hollow General's greatsword: 2.1 m, modelled around its middle. */
  crownslayer: {
    url: 'models/private/crownslayer.glb', name: 'Crownslayer',
    points: { grip: [0, 0.74, 0], bladeBase: [0, 0.5, 0], bladeTip: [0, -1.05, 0], flat: [0, 0, 1] },
    hand: { ...hand, position: [0.03, 0.12, 0.03] }, sheath: back, second: -0.26,
    thickness: 0.14, reach: 0.15, glow: { rest: 0.8, heavy: 2.2, focus: 0.8, awake: 1.5 },
  },
};
/** Start and end of the edge, measured from the middle of the handle. */
export const edgeOf = (s: WeaponSpec): [number, number] => { const { grip: g, bladeBase: b, bladeTip: t } = s.points, d = (a: V3) => Math.hypot(a[0] - g[0], a[1] - g[1], a[2] - g[2]); return [d(b), d(t)]; };
