import type { MusicId } from './musicBank';

/** Everything the music may be asked to be. The game says which; `director.ts` decides when to change. */
export type MusicState = 'menu' | 'opening' | 'explore' | 'danger' | 'combat' | 'boss' | 'turn' | 'bossRage' | 'wrath' | 'victory' | 'defeat' | 'emotional' | 'ancestors' | 'heroic' | 'bond' | 'obarun' | 'companion' | 'companionSlow' | 'silent';
export interface MusicCue {
  /** The game's own recording in public/audio/music. Null is silence. */
  own: MusicId | null;
  /** Which of the person's own files may stand in for it, when they choose to. Files are never part of the game: see docs/AUDIO.md. */
  reference?: string;
  level: number; /** Seconds to come in, and seconds for what was playing to leave. */ fade: readonly [number, number];
  /** Goes on from where it was left if it was heard less than this many seconds ago. 0 always begins again. */
  resume: number; /** What is likely to be wanted next, so that it is ready. */ next?: readonly MusicState[];
}
export const MUSIC_CUES: Record<MusicState, MusicCue> = {
  menu: { own: 'oath', reference: 'im-enzo-kori-odan', level: 0.85, fade: [1.2, 1.5], resume: 600, next: ['opening'] },
  opening: { own: 'opening', reference: 'damnation', level: 0.9, fade: [1.6, 1.6], resume: 0, next: ['explore'] },
  explore: { own: 'morning', reference: 'morning-breeze', level: 0.6, fade: [3.5, 3], resume: 900, next: ['combat', 'danger'] },
  danger: { own: 'ashfall', reference: 'forest-of-torment', level: 0.75, fade: [2.6, 2.8], resume: 600, next: ['combat'] },
  combat: { own: 'hunt', reference: 'defend-yourself', level: 0.85, fade: [0.5, 1.2], resume: 45, next: ['explore', 'wrath'] },
  boss: { own: 'warlord', reference: 'going-to-attack', level: 0.95, fade: [0.5, 1.2], resume: 60, next: ['wrath', 'bossRage'] },
  /** A great foe changing: the music falls away so that the silence can be heard. */
  turn: { own: null, level: 0, fade: [0.1, 0.5], resume: 0, next: ['bossRage'] },
  bossRage: { own: 'hollow', reference: 'going-to-attack', level: 1, fade: [0.15, 0.6], resume: 60, next: ['wrath'] },
  wrath: { own: 'wrath', reference: 'heart-of-battle', level: 1, fade: [0.12, 0.35], resume: 0 },
  victory: { own: 'dawn', reference: 'ill-become-king', level: 0.9, fade: [0.3, 1.2], resume: 0, next: ['explore'] },
  defeat: { own: 'dust', level: 0.9, fade: [0.6, 0.8], resume: 0, next: ['explore', 'combat'] },
  emotional: { own: 'sorrow', reference: 'inner-quest', level: 0.85, fade: [1.8, 1.6], resume: 120, next: ['explore'] },
  ancestors: { own: 'ancestors', reference: 'palaver-of-the-wise', level: 0.9, fade: [1.8, 1.8], resume: 300 },
  heroic: { own: 'oath', reference: 'im-enzo-kori-odan', level: 0.95, fade: [0.8, 1.2], resume: 0 },
  /** Written and ready, but nothing in Chapter I asks for these four. */
  bond: { own: 'hearth', level: 0.85, fade: [1.8, 1.6], resume: 120 },
  obarun: { own: 'crown', level: 0.9, fade: [1.2, 1.2], resume: 120 },
  companion: { own: 'road', level: 0.85, fade: [1.5, 1.5], resume: 120 },
  companionSlow: { own: 'road-two', level: 0.9, fade: [1.5, 1.5], resume: 120 },
  silent: { own: null, level: 0, fade: [1, 2], resume: 0 },
};
/** The names a reference file goes by, and the title it was sent under. */
export const REFERENCES: Record<string, string> = { 'damnation': 'Damnation', 'defend-yourself': 'Defend Yourself', 'forest-of-torment': 'Forest of Torment', 'going-to-attack': 'Going to Attack', 'heart-of-battle': 'Heart of Battle', 'ill-become-king': 'I\'ll Become King', 'im-enzo-kori-odan': 'I\'m Enzo Kori-Odan', 'inner-quest': 'Inner Quest', 'morning-breeze': 'Morning Breeze', 'palaver-of-the-wise': 'Palaver of the Wise' };

export const MUSIC_RULES = {
  /** Seconds of quiet before fight music lets go, and the least time danger or peace is held before the other may return. */
  calm: 3.5, settle: 9,
  /** How near a foe who does not know of Ade yet makes a place dangerous, in metres. */
  threat: 26,
  /** How long Ancestral Wrath holds the music. */
  wrath: 11,
  /** The most decoded music kept at once, in seconds of sound. Forty seconds are about fifteen megabytes. */
  keep: { desk: 230, small: 120 },
  /** How far the music leans back: under narration, under words that matter, and while the game is paused. */
  duck: { narration: 0.34, dialogue: 0.55, paused: 0.5 },
} as const;
export type Bus = 'master' | 'music' | 'narration' | 'sfx' | 'ambience';
export const BUSES: readonly Bus[] = ['master', 'music', 'narration', 'sfx', 'ambience'];
export const DEFAULT_LEVELS: Record<Bus, number> = { master: 0.8, music: 0.85, narration: 1, sfx: 0.9, ambience: 0.8 };
