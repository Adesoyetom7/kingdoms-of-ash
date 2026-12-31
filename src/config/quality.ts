/** Graphics levels. Nothing here changes by itself while playing; the player chooses. */
export type Quality = 'high' | 'balanced' | 'low';
export const QUALITY: Record<Quality, { name: string; /** Lowest and highest pixels drawn per screen pixel. */ dpr: [number, number]; /** Edge smoothing samples. */ msaa: number; /** Shadow map size. */ shadow: number; bloom: boolean }> = {
  high: { name: 'High', dpr: [1, 1.5], msaa: 4, shadow: 2048, bloom: true },
  balanced: { name: 'Balanced', dpr: [1, 1], msaa: 4, shadow: 1536, bloom: true },
  low: { name: 'Performance', dpr: [0.75, 0.75], msaa: 2, shadow: 1024, bloom: true },
};
