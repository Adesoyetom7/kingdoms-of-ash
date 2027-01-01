# Delivery: audio, narration, legs and the Hollow General (2027-01-01)

## What changed

- **Ade's legs.** Four causes found and fixed; see "Legs" in `ADE.md`.
- **Sound system.** One manager with master, music, narration, effects and ambience volumes, mute, saved settings, and loading of music only when it is near.
- **Music.** An original score of 16 pieces and a music state for every moment asked for. Aurion tracks can stand in on your own computer.
- **Effects.** 222 takes from 141 recordings. New: wood and grass footsteps, gear, rolls, crumbling stone, embers, wind, distant war, shrine elders, and sounds for menus, saving and potions.
- **Narration.** Lines appear with the voice, music leans back, skip silences at once, replay from the page or the title. It waits for Adeola's files.
- **The Hollow General.** Resurrection of the Hollow at 40 % health; values and results in `CHAPTER-1-RESULTS.md`.

## Audio you supplied

All ten Aurion tracks were received, opened and played in the running game on the build machine: Damnation, Defend Yourself, Forest of Torment, Going to Attack, Heart of Battle, I'll Become King, I'm Enzo Kori-Odan, Inner Quest, Morning Breeze, Palaver of the Wise. None is in Git, in the build or in the playable link.

## Still missing

| What | Where it goes |
|---|---|
| Adeola's ten lines, `opening1.mp3` to `opening10.mp3` | `public/audio/voice/`; script and settings in `NARRATION.md` |
| Her lines for the later pages, if you want them | the same folder, for example `hunter1.mp3` |
| Spoken line for the General ("You cannot extinguish what is already dead."), by an African English voice | `public/audio/voice/generalRises1.mp3` |
| Kora, talking drum and shekere recordings, if you want the real instruments | send them; a harp, a bent frame drum and a cabasa stand in |
| A reference for defeat | none was sent; the game's own piece plays |

To use the Aurion tracks while developing, put them in `reference-audio/` under the names in `AUDIO.md`. In the playable link, use Settings, "Try your own audio files".

## Tests

- 181 of 181 automatic tests pass, including a scripted run through the whole chapter, and the type check is clean.
- Seen in the running game: the whole resurrection, music changing from boss to silence to the risen theme, narration timing and skipping (with stand-in tones, not a voice), all ten reference tracks found and played.
- The finished build starts under the same security rules as the link, with no errors.

## Known limits

- Nobody has listened to the music or the new effects. They were checked by measurement only: key, loudness, clipping.
- Frame rate and loading on a real Mac, and everything on a phone, are untested.
- The fights were played by scripts, not people.
- `scripts/narrate.mjs` has never been run against ElevenLabs.
- Themes for the romance, Obarun and the companion are composed but play nowhere in Chapter I.

## Licences outstanding

- **Aurion soundtrack:** written permission from its owners is needed before any track can be in the game, the link or the repository.
- **Adeola's voice:** check that your ElevenLabs plan allows commercial use, and that the voice's own terms do.
- Everything else new is CC0. Ade's model keeps its Meshy CC BY 4.0 credit.

## Files

```
.gitignore
art/audio/bake.py
art/audio/score.py
art/audio/sources.md
docs/ADE.md
docs/ARCHITECTURE.md
docs/AUDIO.md
docs/CHAPTER-1-RESULTS.md
docs/NARRATION.md
package.json
public/audio/music/ancestors.mp3
public/audio/music/ashfall.mp3
public/audio/music/crown.mp3
public/audio/music/dawn.mp3
public/audio/music/dust.mp3
public/audio/music/hearth.mp3
public/audio/music/hollow.mp3
public/audio/music/hunt.mp3
public/audio/music/morning.mp3
public/audio/music/oath.mp3
public/audio/music/opening.mp3
public/audio/music/road-two.mp3
public/audio/music/road.mp3
public/audio/music/sorrow.mp3
public/audio/music/warlord.mp3
public/audio/music/wrath.mp3
public/audio/sounds.mp3
scripts/narrate.mjs
scripts/voices.mjs
src/audio/audio.ts
src/audio/director.ts
src/audio/mixer.ts
src/audio/soundtrack.ts
src/config/ashbound.ts
src/config/ashboundBlade.json
src/config/attacks.ts
src/config/enemies.ts
src/config/heroMotion.ts
src/config/music.ts
src/config/musicBank.ts
src/config/narration.ts
src/config/soundBank.ts
src/config/story.ts
src/config/voice.ts
src/config/voiceFiles.ts
src/game.ts
src/render/character/native/ashboundAnimator.ts
src/render/character/native/clipAnimator.ts
src/render/character/native/clipBank.ts
src/render/character/native/nativeView.ts
src/render/effects/particles.ts
src/render/stage.ts
src/sim/combat.ts
src/sim/enemy.ts
src/sim/simulation.ts
src/sim/types.ts
src/state/store.ts
src/ui/Screens.tsx
src/ui/Story.tsx
src/ui/style.css
tests/awakening.test.ts
tests/music.test.ts
tests/resurrection.test.ts
tools/motion.ts
vite.config.ts
```
