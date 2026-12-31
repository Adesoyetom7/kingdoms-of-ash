/** One place for the mood of the region. Another region is another one of these. */
export const ATMOSPHERE = {
  sunDir: [-0.62, 0.36, -0.7] as const,
  sunColor: 0xffb070, sunIntensity: 4.4,
  skyFill: 0x8fa0b8, groundFill: 0x6b4a34, fillIntensity: 1.25,
  /** Soft light from behind the camera so Ade reads against the glow. */
  cameraFill: 0xc9b8a8, cameraFillIntensity: 0.55,
  fog: { near: [0.29, 0.235, 0.205] as const, sun: [0.98, 0.5, 0.22] as const, density: 0.0125, heightFalloff: 0.05, base: 2 },
  exposure: 1.0,
  wind: [1.5, 0.5] as const,
  shadow: { size: 2048, extent: 24 },
} as const;
