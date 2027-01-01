/** How Adeola's narration is made (scripts/narrate.mjs, docs/NARRATION.md). The game itself never reads this, and no key belongs here. */
export const NARRATION = {
  voiceId: 'tMe86XfyOYDzkWDEk6AQ', model: 'eleven_multilingual_v2', format: 'mp3_44100_128',
  settings: { stability: 0.42, similarity_boost: 0.8, style: 0.3, speed: 0.88, use_speaker_boost: true },
} as const;
