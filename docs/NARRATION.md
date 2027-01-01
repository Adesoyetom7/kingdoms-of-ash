# Narration script: the opening

Narrator: **Adeola** (ElevenLabs), voice ID `tMe86XfyOYDzkWDEk6AQ`. None of this has been generated yet: the work was done without access to an ElevenLabs account.

## Settings

| Setting | Value |
|---|---|
| Model | Eleven Multilingual v2 (`eleven_multilingual_v2`) |
| Stability | 42 % |
| Similarity | 80 % |
| Style exaggeration | 30 % |
| Speed | 0.88 |
| Speaker boost | on |
| Output | MP3, 44.1 kHz, 128 kbps |

These are starting points chosen by reasoning, not by ear. If she sounds unsteady from line to line, raise stability to 50 to 55. If she sounds flat, lower it to 35 or raise style to 40. If she rushes, lower speed to 0.82.

## Lines and filenames

One file for each line, in `public/audio/voice/`. Type only the words in the second column; the notes say how each should feel when you choose between takes. Trim nothing: the game adds the pause in the last column itself.

| File | Words | Feeling | Pause after |
|---|---|---|---|
| `opening1.mp3` | Before the ashes, there was a kingdom. | Quiet, close, as if the fire has just been lit. | 1.3 s |
| `opening2.mp3` | Its people prospered beneath a golden crown, bound by an oath that had endured for generations. | Warm and proud. She remembers it. | 1.1 s |
| `opening3.mp3` | Then came betrayal. | Flat and low. Let it land. | 1.9 s |
| `opening4.mp3` | The throne was stolen, the royal bloodline hunted, and the kingdom consumed by a mysterious corruption. | Slower. Each loss a little heavier than the last. | 1.5 s |
| `opening5.mp3` | One heir survived. | Almost a whisper, then lift on "survived". | 1.2 s |
| `opening6.mp3` | His name was Ade. | Plain. His name is enough. | 1.6 s |
| `opening7.mp3` | For years, he carried the memory of everything that had been taken from him. | Tender, tired. | 1.2 s |
| `opening8.mp3` | Now, he returns to a homeland that no longer remembers its rightful heir. | Steady. Sorrow under the words, not on top of them. | 1.3 s |
| `opening9.mp3` | His journey begins without a weapon, without an army and without a crown. | Firm. Let "without" fall a little lower each time. | 1.5 s |
| `opening10.mp3` | But the oath remains. | Low and certain. Leave silence after it. | 2.6 s |

The game shows each line as her voice begins it, lowers the music while she speaks, and brings it back after. Space goes to the next line and Escape skips the story; either silences her at once. R hears it from the start, and the title screen has "Hear the opening".

## Three ways to put her in

1. **Send the ten files in the chat**, or one long file of the whole opening, and they will be added for you.
2. **Put them in the folder** `public/audio/voice/` with the names above. `npm run dev` and every build find them and measure their lengths.
3. **Hear them at once** in the finished game: Settings, "Try your own audio files", and choose all ten. They stay on your computer and are forgotten when the page closes.

With a key on your own computer, `ELEVENLABS_API_KEY=... node scripts/narrate.mjs` makes all ten with these settings. It has not been run against ElevenLabs. Never put the key in a file of the project; the game does not need it.

Other pages work the same way with their own names: `hunter1.mp3`, `silent1.mp3`, `commander1.mp3`, `sanctuary1.mp3`, `whispering1.mp3` and so on. Their words are in `src/config/story.ts`.
