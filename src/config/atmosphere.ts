/** One place for the mood of the region. Another region is another one of these. Everything here may be changed freely; nothing in the game rules reads it. */
export const ATMOSPHERE = {
  /** Where the light leaks through the cloud: high and a little ahead, so shadows are short, soft and never fall back over the path. */
  sunDir: [0.52, 0.74, 0.42] as const,
  sunColor: 0xd6dde6, sunIntensity: 2.7,
  skyFill: 0x93a7c0, groundFill: 0x4a3f36, fillIntensity: 0.92, ambient: 0.05,
  /** Soft light from behind the camera so Ade and whoever he faces always read against the grey. */
  cameraFill: 0xc9ced6, cameraFillIntensity: 0.55,
  fog: { near: [0.098, 0.118, 0.145] as const, sun: [0.15, 0.115, 0.075] as const, density: 0.0062, heightFalloff: 0.075, base: 2 },
  wind: [1.9, 0.7] as const,
  shadow: { size: 2048, extent: 24, /** Width of the soft edge, and how much of the light it takes away: cloud light reaches everywhere. */ soft: 4.5, strength: 0.8 },
  /** Ground fog lying in the low places. */
  mist: { count: 112, alpha: 0.13 },
  /** Warm light of the fires: strength and reach in metres. The cool air around them is what makes them welcome. */
  fire: { color: 0xff8a3c, strength: 30, reach: 15 },
} as const;

/**
 * Weather. Showers come and go by themselves; `rain` in a place is how hard the hardest shower falls there. `wet` is how damp the
 * stone stays between them. Set `rain` to 0 everywhere for a dry day.
 */
export const WEATHER = {
  on: true,
  /** Seconds from one shower to the next, the share of that time it rains, and the seconds it takes to come and go. */
  every: 150, share: 0.45, fade: 14, first: 40,
  drops: 1500, wet: 0.5,
  /** Distant thunder: seconds between, at least and at most. The flash is a faint brightening of the cloud, never a strobe. */
  thunder: [38, 85] as const, flash: 0.35,
} as const;

/** How each stretch of the road feels. Values blend from one to the next as Ade walks north. Fog and light are multiples of the region's own. */
export interface Mood { z: number; fog: number; light: number; mist: number; rain: number; tint: readonly [number, number, number] }
export const MOODS: readonly Mood[] = [
  { z: 24, fog: 0.95, light: 0.84, mist: 0.9, rain: 0.5, tint: [0.92, 1, 1.09] }, // the shelter and the fields: before the day has warmed
  { z: -28, fog: 1, light: 0.88, mist: 0.9, rain: 0.8, tint: [0.95, 1, 1.05] },
  { z: -52, fog: 1.35, light: 0.76, mist: 1.3, rain: 0.9, tint: [0.96, 1, 1.03] }, // the dead village: close and damp
  { z: -82, fog: 1.25, light: 0.7, mist: 1.2, rain: 0.35, tint: [0.9, 1.02, 1.02] }, // under the old trees: green shade
  { z: -102, fog: 1, light: 0.78, mist: 0.7, rain: 0.1, tint: [1, 1, 0.97] }, // the hunter's fire
  { z: -146, fog: 1.3, light: 0.72, mist: 1.4, rain: 0.5, tint: [0.92, 1.01, 1.03] },
  { z: -176, fog: 0.9, light: 0.94, mist: 0.5, rain: 1, tint: [0.9, 0.99, 1.1] }, // the cliff road: wind and open rain
  { z: -232, fog: 1.05, light: 0.8, mist: 0.6, rain: 0.9, tint: [0.96, 0.99, 1.04] },
  { z: -258, fog: 1.1, light: 0.72, mist: 0.5, rain: 0.35, tint: [1.08, 0.97, 0.92] }, // the commander's yard: lit by its own fires
  { z: -292, fog: 0.85, light: 0.98, mist: 0.4, rain: 0.9, tint: [0.92, 1, 1.08] }, // the bridge: everything falls away
  { z: -320, fog: 1.15, light: 0.78, mist: 0.9, rain: 0.8, tint: [0.97, 1, 1.02] },
  { z: -350, fog: 0.95, light: 0.95, mist: 0.6, rain: 0.15, tint: [1.07, 1.01, 0.9] }, // the sanctuary: the cloud thins, and the light goes gold
  { z: -394, fog: 0.85, light: 1.1, mist: 0.7, rain: 0, tint: [1.16, 1.03, 0.82] },
  { z: -420, fog: 1.2, light: 0.74, mist: 1, rain: 1, tint: [0.94, 1, 1.05] }, // the Warfield
  { z: -470, fog: 1, light: 0.72, mist: 0.5, rain: 0.25, tint: [1.08, 0.95, 0.9] }, // the court: embers in the air
];
export function moodAt(z: number): Omit<Mood, 'z'> {
  let i = 0; while (i < MOODS.length - 2 && z < MOODS[i + 1].z) i++; const a = MOODS[i], b = MOODS[i + 1], k = Math.min(1, Math.max(0, (a.z - z) / (a.z - b.z))), s = k * k * (3 - 2 * k), m = (x: number, y: number) => x + (y - x) * s;
  return { fog: m(a.fog, b.fog), light: m(a.light, b.light), mist: m(a.mist, b.mist), rain: m(a.rain, b.rain), tint: [m(a.tint[0], b.tint[0]), m(a.tint[1], b.tint[1]), m(a.tint[2], b.tint[2])] };
}
/** How hard it rains right now, 0 to 1, before the place has its say. */
export function shower(t: number) { const W = WEATHER; if (!W.on || t < W.first) return 0; const c = (t - W.first) % W.every, len = W.every * W.share; return c > len ? 0 : Math.min(1, c / W.fade, (len - c) / W.fade) * (0.72 + 0.28 * Math.sin(t * 0.13)); }

/** Light for a cutscene that shows another time. Colours multiply the region's own. `rain` and `ash` are amounts, 0 to 1. */
export interface SceneMood { sky: readonly [number, number, number]; fog: readonly [number, number, number]; thick: number; sun: number; sunColor: number; fill: number; fillColor: number; rain: number; ash: number }
export const SCENE_MOODS: Record<string, SceneMood> = {
  /** The kingdom as it was: late sun under high cloud. */
  before: { sky: [1.75, 1.28, 0.86], fog: [1.9, 1.35, 0.85], thick: 0.55, sun: 4.6, sunColor: 0xffc27a, fill: 1.35, fillColor: 0xffdcb0, rain: 0, ash: 0 },
  /** The night it fell. */
  fall: { sky: [0.62, 0.2, 0.15], fog: [0.62, 0.2, 0.15], thick: 1.5, sun: 1.5, sunColor: 0xff6a3c, fill: 0.62, fillColor: 0x8a5a5e, rain: 0, ash: 1 },
  /** Years after, before it is properly light. */
  waking: { sky: [0.72, 0.8, 0.92], fog: [0.8, 0.86, 0.95], thick: 1, sun: 1.7, sunColor: 0xbfd0e6, fill: 1.15, fillColor: 0x9fb2cc, rain: 0.55, ash: 0.3 },
  /** The same light under a roof, where no rain falls. */
  shelter: { sky: [0.72, 0.8, 0.92], fog: [0.8, 0.86, 0.95], thick: 1, sun: 1.7, sunColor: 0xbfd0e6, fill: 1.15, fillColor: 0x9fb2cc, rain: 0, ash: 0 },
};
