// Lists the spoken lines in public/audio/voice, so that the game knows which it has. Runs by itself before `npm run dev` and every build.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../public/audio/voice/', import.meta.url), out = new URL('../src/config/voiceFiles.ts', import.meta.url);
const keys = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => /^[A-Za-z]+\d+\.mp3$/.test(f)).map((f) => f.slice(0, -4)).sort(new Intl.Collator('en', { numeric: true }).compare);
const text = `/** Written by scripts/voices.mjs: every spoken line there is a recording of in public/audio/voice. */\nexport const VOICE_FILES: readonly string[] = [${keys.map((k) => `'${k}'`).join(', ')}];\n`;
if (!existsSync(out) || readFileSync(out, 'utf8') !== text) writeFileSync(out, text);
console.log(`${keys.length} spoken lines`);
