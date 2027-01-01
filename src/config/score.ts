import type { SoundId } from './soundBank';

/** One kind of music: which string chords may follow each other, how long between them, and what joins in. */
export interface Score { chords: readonly SoundId[]; /** Seconds from one chord to the next, at least and at most. */ every: readonly [number, number]; level: number; /** The held low note under everything. */ hold: number; /** Chance that the men's chant, the throat singer or a bowl answers a chord. */ voice: number; throat: number; bowl: number; /** Chance of a far drum under a chord. */ drum: number }
export const SCORES = {
  silent: { chords: [], every: [4, 4], level: 0, hold: 0, voice: 0, throat: 0, bowl: 0, drum: 0 },
  title: { chords: ['strHome', 'strFall', 'strHome', 'strOpen'], every: [7, 8.5], level: 0.75, hold: 0.6, voice: 0.35, throat: 0, bowl: 0.5, drum: 0.2 },
  /** Walking a dead country: long gaps, so the wind and his own steps are heard. */
  explore: { chords: ['strLow', 'strHome', 'strFall', 'strLow', 'strOpen'], every: [11, 21], level: 0.42, hold: 0.3, voice: 0.2, throat: 0.08, bowl: 0.25, drum: 0.1 },
  /** Someone has begun to notice. */
  wary: { chords: ['strDread', 'strLow'], every: [6.5, 8], level: 0.55, hold: 0.7, voice: 0, throat: 0.3, bowl: 0, drum: 0.5 },
  fight: { chords: ['strLow', 'strDread', 'strFall'], every: [6.3, 6.6], level: 0.42, hold: 0.5, voice: 0, throat: 0.25, bowl: 0, drum: 0 },
  before: { chords: ['strHome', 'strLift', 'strOpen', 'strHome'], every: [5.4, 5.4], level: 0.95, hold: 0.5, voice: 0.7, throat: 0, bowl: 0.6, drum: 0 },
  fall: { chords: ['strDread', 'strFall', 'strDread'], every: [5, 5.4], level: 0.95, hold: 1, voice: 0, throat: 0.7, bowl: 0, drum: 1 },
  waking: { chords: ['strLow', 'strFall', 'strHome'], every: [7, 7.5], level: 0.6, hold: 0.45, voice: 0.3, throat: 0, bowl: 0.3, drum: 0 },
  /** The kingdom seen whole, and the sword taken up. */
  vow: { chords: ['strVow', 'strLift', 'strOpen', 'strVow'], every: [5.6, 6], level: 1.05, hold: 0.8, voice: 1, throat: 0.2, bowl: 0.5, drum: 1 },
  /** A fight with somebody who has a name. */
  boss: { chords: ['strDread', 'strLow', 'strDread', 'strFall'], every: [5.2, 5.6], level: 0.7, hold: 0.9, voice: 0.2, throat: 0.6, bowl: 0, drum: 1 },
  /** The last of the Hollow General: everything at once. */
  last: { chords: ['strVow', 'strDread', 'strLift', 'strFall'], every: [4.2, 4.5], level: 1, hold: 1, voice: 0.85, throat: 0.7, bowl: 0.2, drum: 1 },
} as const satisfies Record<string, Score>;
export type ScoreId = keyof typeof SCORES;
