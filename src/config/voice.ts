/** True while the spoken lines are stand-ins. The story page then says so on screen. */
export const TEMPORARY_VOICE = false;
/** Who reads the story, for the credits. */
export const NARRATOR = 'Adeola';
/** Seconds of silence after each line of a page that is read aloud. Lines not listed have `rest`. */
export const RESTS: Record<string, readonly number[]> = { opening: [1.3, 1.1, 1.9, 1.5, 1.2, 1.6, 1.2, 1.3, 1.5, 2.6] };
export const REST = 1.1;
