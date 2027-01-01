# Sound

Every sound in the game is cut from real recordings. Nothing is synthesised any more.

- **Source.** 141 recordings from Freesound, fetched through the FSD50K research collection. Only clips whose makers released them as **CC0 1.0** (public domain, no credit required, commercial use allowed) are used; `art/audio/bake.py` stops if a clip has any other licence. The full list with links and names is in `art/audio/sources.md`. The game credits thank Freesound and FSD50K anyway.
- **Bank.** `public/audio/sounds.mp3` holds all takes end to end. `src/config/soundBank.ts` says where each one starts. Both are written by the bake script; do not edit them by hand.
- **Layers.** A sword hit is a blade edge, a body thump and, on armoured soldiers, a separate mail or plate layer chosen by the force of the blow. Clash, shield, parry and guard break each have their own recordings.
- **Variation.** Most sounds have 3 to 6 takes. The same take never plays twice in a row, and each play shifts pitch and level a little (`vary` in `src/audio/audio.ts`).
- **Timing.** Swings are placed so that their loudest moment meets the contact frame. Hits, blocks and parries play on the simulation event of the contact itself. Footsteps play when a sole meets the ground, with separate takes for earth and stone.
- **Place.** Cues are panned to where they happened, lose treble with distance, and share one outdoor room.

- **Weather.** Rain follows the visible shower, and thunder follows the visible flash by one to three seconds.
- **Country.** Gusts, crumbling stone, embers and, in the ruins, distant drums and steel. At the shrine, elders murmur.

## How it is put together

| File | Does |
|---|---|
| `src/audio/audio.ts` | The one manager the game talks to: cues, voices, ambience, settings |
| `src/audio/mixer.ts` | Five volumes (master, music, narration, effects, ambience), mute, and leaning back under speech |
| `src/audio/director.ts` | Decides which music state the moment calls for. Plain logic, no sound in it |
| `src/audio/soundtrack.ts` | Plays one piece at a time, crossfades, loads what is next and lets go of what is not needed |
| `src/config/music.ts` | The music states, the piece and level of each, fade times, memory budget |

Nothing starts before the first click or key, as browsers require. Volumes and mute are saved with the other settings. If a file is missing or will not decode, the game goes on without it. At most 230 seconds of decoded music are kept (120 on small devices); the rest is fetched when it is close to being needed.

## Music

The score is the game's own, written and arranged in `art/audio/score.py` and played by recorded instruments, all CC0: VCSL and VSCO 2 CE by Versilian Studios, and the Freesound voices and drums above. 16 pieces, about 12 MB, in `public/audio/music/`.

Three parts are stand-ins. No free kora recording was found, so the **kora part is played on a recorded folk harp**. The **talking drum is a recorded frame drum with its pitch bent**. The **shekere is a recorded cabasa**, its close relative. The balafon is a real one. Real kora, talking drum and shekere players would lift the whole score.

| State | When | Own piece | Reference track |
|---|---|---|---|
| menu | Title | oath | I'm Enzo Kori-Odan |
| opening | Opening story | opening | Damnation |
| explore | Peaceful ground | morning | Morning Breeze |
| danger | Foes near, or dark places | ashfall | Forest of Torment |
| combat | A fight | hunt | Defend Yourself |
| boss | Commander, Brute, General | warlord | Going to Attack |
| turn | A boss changing | silence | silence |
| bossRage | The General risen | hollow | Going to Attack |
| wrath | 11 s after Ancestral Wrath, then back | wrath | Heart of Battle |
| victory | A boss falls | dawn | I'll Become King |
| defeat | Ade falls | dust | none sent |
| emotional | Quiet story moments | sorrow | Inner Quest |
| ancestors | The shrine | ancestors | Palaver of the Wise |
| heroic | Taking up the Oathkeeper | oath | I'm Enzo Kori-Odan |
| bond, obarun, companion, companionSlow | Ready, unused in Chapter I | hearth, crown, road, road-two | none sent |

## Reference tracks (not part of the game)

The ten Aurion tracks are for listening beside the game until permission to use them is given. They are not in this repository, in `public/`, or in any build.

- **While developing:** put them in `reference-audio/` at the top of the project (git ignores it) under these names: `damnation.mp3`, `defend-yourself.mp3`, `forest-of-torment.mp3`, `going-to-attack.mp3`, `heart-of-battle.mp3`, `ill-become-king.mp3`, `im-enzo-kori-odan.mp3`, `inner-quest.mp3`, `morning-breeze.mp3`, `palaver-of-the-wise.mp3`. `npm run dev` serves that folder; builds do not know it.
- **In the finished game:** Settings, "Try your own audio files". The files stay on the player's computer and are forgotten when the page closes.
- **Once permission is given:** move the file to `public/audio/music/`, and name it in `src/config/musicBank.ts` and `MUSIC_CUES`. Keep the written permission with the project.

## Narration

See `NARRATION.md`. Files go in `public/audio/voice/`. Their lengths are written to `src/config/voiceFiles.ts` by `npm run voices`, which also runs before every build.

## Rebuild

    python3 -m venv v && v/bin/pip install numpy scipy soundfile lameenc pillow
    v/bin/python art/audio/bake.py <folder for the downloads>

    v/bin/python art/audio/score.py <VCSL folder> <VSCO 2 CE folder> [pieces]

To replace a sound, change its recipe in `bake.py`. To add one of your own, put the file in the downloads folder and add a recipe and a source line, with its licence.
