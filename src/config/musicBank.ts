/** Written by art/audio/score.py. Each piece in public/audio/music: how long one turn of it is, in seconds, and whether it goes round. */
export const MUSIC = {
  'oath': [68.5714, true],
  'opening': [72.7273, true],
  'morning': [75.7895, true],
  'ashfall': [64.0, true],
  'hunt': [47.2131, true],
  'warlord': [42.3529, true],
  'hollow': [38.9189, true],
  'wrath': [14.5455, true],
  'dawn': [31.087, false],
  'dust': [27.0769, false],
  'sorrow': [66.2069, true],
  'ancestors': [71.1111, true],
  'hearth': [54.8571, true],
  'road': [40.0, true],
  'road-two': [61.9355, true],
  'crown': [68.5714, true],
} as const satisfies Record<string, readonly [number, boolean]>;
export type MusicId = keyof typeof MUSIC;
/** Silence kept before the start of a looping file, so it can begin anywhere in that stretch and still join itself. */
export const MUSIC_PAD = 0.12;
