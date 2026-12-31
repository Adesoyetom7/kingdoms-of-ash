/** One place for the mood of the region. Another region is another one of these. */
export const ATMOSPHERE = {
  /** Low over the open eastern valley and a little behind the way north, so it rakes across the carved fronts Ade walks towards. */
  sunDir: [0.72, 0.48, 0.38] as const,
  sunColor: 0xffbf86, sunIntensity: 5.0,
  skyFill: 0xaaaed0, groundFill: 0x86694c, fillIntensity: 1.15,
  /** Soft light from behind the camera so Ade reads against the glow. */
  cameraFill: 0xc6c0be, cameraFillIntensity: 0.55,
  fog: { near: [0.215, 0.185, 0.215] as const, sun: [0.78, 0.44, 0.24] as const, density: 0.0062, heightFalloff: 0.05, base: 2 },
  exposure: 1.0,
  wind: [1.5, 0.5] as const,
  shadow: { size: 2048, extent: 24 },
} as const;
