/** What phones leave out whatever the setting: reach of things in metres, half the width of the ground that has shadows, flames that light the ground, and how often shadows are redrawn (every so many frames). */
export const LITE = { statics: 115, assets: 120, shadow: 17, lamps: 1, shadowEvery: 2, /** Shares of the sharpness a phone steps down through by itself, until it runs at `steady` frames a second. */ sharp: [1, 0.85, 0.72, 0.6], steady: 48 } as const;
/** Graphics levels. On a computer nothing here changes by itself while playing; the player chooses. */
export type Quality = 'high' | 'balanced' | 'low' | 'phone';
export const QUALITY: Record<Quality, { name: string; /** Lowest and highest pixels drawn per screen pixel. */ dpr: [number, number]; /** Edge smoothing samples. */ msaa: number; /** Shadow map size. */ shadow: number; bloom: boolean; /** How far away full-detail buildings stay, against the usual distance. */ detail: number; /** Share of the grass that grows. Read once, when the land is built. */ grass: number }> = {
  high: { name: 'High', dpr: [1, 1.5], msaa: 4, shadow: 2048, bloom: true, detail: 1, grass: 1 },
  balanced: { name: 'Balanced', dpr: [1, 1], msaa: 4, shadow: 1536, bloom: true, detail: 0.8, grass: 1 },
  low: { name: 'Performance', dpr: [0.75, 0.75], msaa: 2, shadow: 1024, bloom: true, detail: 0.55, grass: 1 },
  phone: { name: 'Phone', dpr: [1, 1], msaa: 2, shadow: 1024, bloom: true, detail: 0.36, grass: 0.35 },
};
