// Makes the narration with ElevenLabs, on your own computer: ELEVENLABS_API_KEY=... node scripts/narrate.mjs [opening hunter ...] [--again]
// The key is read from the environment and sent only to ElevenLabs. It is never written anywhere, and nothing in the game knows of it.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { NARRATION } from '../src/config/narration.ts';
import { STORY_TEXTS } from '../src/config/story.ts';
const key = process.env.ELEVENLABS_API_KEY, args = process.argv.slice(2), again = args.includes('--again'), pages = args.filter((a) => !a.startsWith('--')), dir = new URL('../public/audio/voice/', import.meta.url);
if (!key) { console.error('Set ELEVENLABS_API_KEY first. Do not put it in a file of this project.'); process.exit(1); }
mkdirSync(dir, { recursive: true });
for (const page of pages.length ? pages : ['opening']) {
  const lines = STORY_TEXTS[page]?.lines; if (!lines) { console.error(`There is no page called ${page}. There are: ${Object.keys(STORY_TEXTS).join(', ')}`); process.exit(1); }
  for (const [i, text] of lines.entries()) {
    const out = new URL(`${page}${i + 1}.mp3`, dir); if (existsSync(out) && !again) { console.log(`${page}${i + 1} is there already`); continue; }
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${NARRATION.voiceId}?output_format=${NARRATION.format}`, {
      method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      // What stands before and after keeps the voice in one breath from file to file.
      body: JSON.stringify({ text, model_id: NARRATION.model, voice_settings: NARRATION.settings, previous_text: lines.slice(Math.max(0, i - 2), i).join(' ') || undefined, next_text: lines[i + 1] }),
    });
    if (!r.ok) { console.error(`${page}${i + 1}: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exit(1); } writeFileSync(out, Buffer.from(await r.arrayBuffer())); console.log(`${page}${i + 1}.mp3`);
  }
}
