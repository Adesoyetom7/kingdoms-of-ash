/** One place for the mood of the region. Another region is another one of these. */
export const ATMOSPHERE = {
  sunDir: [-0.62, 0.36, -0.7] as const,
  sunColor: 0xffb887, sunIntensity: 4.6,
  skyFill: 0xa79fc4, groundFill: 0x7a5238, fillIntensity: 1.35,
  /** Soft light from behind the camera so Ade reads against the glow. */
  cameraFill: 0xc9b8a8, cameraFillIntensity: 1.05,
  fog: { near: [0.165, 0.125, 0.135] as const, sun: [0.80, 0.37, 0.16] as const, density: 0.0066, heightFalloff: 0.05, base: 2 },
  exposure: 1.0,
  wind: [1.5, 0.5] as const,
  shadow: { size: 2048, extent: 24 },
} as const;
