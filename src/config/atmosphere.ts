/** One place for the mood of the region. Another region is another one of these. Everything here may be changed freely; nothing in the game rules reads it. */
export const ATMOSPHERE = {
  /** Where the light leaks through the cloud: high and a little ahead, so shadows are short, soft and never fall back over the path. */
  sunDir: [0.52, 0.74, 0.42] as const,
  sunColor: 0xd6dde6, sunIntensity: 2.5,
  skyFill: 0xa9b8c8, groundFill: 0x5d564e, fillIntensity: 1.5, ambient: 0.14,
  /** Soft light from behind the camera so Ade and whoever he faces always read against the grey. */
  cameraFill: 0xc9ced6, cameraFillIntensity: 0.62,
  fog: { near: [0.255, 0.285, 0.315] as const, sun: [0.12, 0.115, 0.1] as const, density: 0.0064, heightFalloff: 0.075, base: 2 },
  wind: [1.9, 0.7] as const,
  shadow: { size: 2048, extent: 24, /** Width of the soft edge, and how much of the light it takes away: cloud light reaches everywhere. */ soft: 4.5, strength: 0.62 },
  /** Ground fog lying in the low places. */
  mist: { count: 46, alpha: 0.2 },
  /** Warm light of the fires: strength and reach in metres. The cool air around them is what makes them welcome. */
  fire: { color: 0xff8a3c, strength: 15, reach: 13 },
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
  { z: 24, fog: 1.25, light: 0.86, mist: 1, rain: 0.5, tint: [0.95, 1, 1.06] }, // the shelter and the fields: grey morning
  { z: -28, fog: 1.1, light: 0.95, mist: 0.9, rain: 0.8, tint: [0.97, 1, 1.03] },
  { z: -48, fog: 1.45, light: 0.84, mist: 1.3, rain: 0.9, tint: [0.97, 1, 1.02] }, // the dead village: close and damp
  { z: -84, fog: 0.9, light: 1.1, mist: 0.6, rain: 0.3, tint: [1.04, 1.01, 0.97] }, // the ancestors' ground: the cloud thins
  { z: -102, fog: 0.95, light: 1.02, mist: 0.4, rain: 0.8, tint: [0.96, 1, 1.05] },
  { z: -130, fog: 1.15, light: 0.92, mist: 0.9, rain: 1, tint: [0.97, 1, 1.02] },
  { z: -165, fog: 1, light: 0.95, mist: 0.5, rain: 0.25, tint: [1.05, 0.98, 0.95] }, // the court: embers in the air
];
export function moodAt(z: number): Omit<Mood, 'z'> {
  let i = 0; while (i < MOODS.length - 2 && z < MOODS[i + 1].z) i++; const a = MOODS[i], b = MOODS[i + 1], k = Math.min(1, Math.max(0, (a.z - z) / (a.z - b.z))), s = k * k * (3 - 2 * k), m = (x: number, y: number) => x + (y - x) * s;
  return { fog: m(a.fog, b.fog), light: m(a.light, b.light), mist: m(a.mist, b.mist), rain: m(a.rain, b.rain), tint: [m(a.tint[0], b.tint[0]), m(a.tint[1], b.tint[1]), m(a.tint[2], b.tint[2])] };
}
/** How hard it rains right now, 0 to 1, before the place has its say. */
export function shower(t: number) { const W = WEATHER; if (!W.on || t < W.first) return 0; const c = (t - W.first) % W.every, len = W.every * W.share; return c > len ? 0 : Math.min(1, c / W.fade, (len - c) / W.fade) * (0.72 + 0.28 * Math.sin(t * 0.13)); }
