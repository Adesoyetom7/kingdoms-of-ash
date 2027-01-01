# Sound

Every sound in the game is cut from real recordings. Nothing is synthesised any more.

- **Source.** 135 recordings from Freesound, fetched through the FSD50K research collection. Only clips whose makers released them as **CC0 1.0** (public domain, no credit required, commercial use allowed) are used; `art/audio/bake.py` stops if a clip has any other licence. The full list with links and names is in `art/audio/sources.md`. The game credits thank Freesound and FSD50K anyway.
- **Bank.** `public/audio/sounds.mp3` holds all takes end to end. `src/config/soundBank.ts` says where each one starts. Both are written by the bake script; do not edit them by hand.
- **Layers.** A sword hit is a blade edge, a body thump and, on armoured soldiers, a separate mail or plate layer chosen by the force of the blow. Clash, shield, parry and guard break each have their own recordings.
- **Variation.** Most sounds have 3 to 6 takes. The same take never plays twice in a row, and each play shifts pitch and level a little (`vary` in `src/audio/audio.ts`).
- **Timing.** Swings are placed so that their loudest moment meets the contact frame. Hits, blocks and parries play on the simulation event of the contact itself. Footsteps play when a sole meets the ground, with separate takes for earth and stone.
- **Place.** Cues are panned to where they happened, lose treble with distance, and share one outdoor room.

- **Music.** `src/config/score.ts` says which chords, voices, bowls and drums belong to each mood; `compose` in `audio.ts` plays them. The notes are a recorded cello section, a men's chant, a throat singer, struck bowls and hand drums, tuned to one key (E). There is no synthesiser in it.
- **Weather.** Rain follows the visible shower, and thunder follows the visible flash by one to three seconds.
- **Placeholder: the narration.** The twelve spoken lines of the opening are a temporary synthetic reading made with Kokoro-82M (Apache 2.0) by `art/audio/narration.py`. All voices in this game must speak African English. The model only has British and American voices, so each line is spelled out by sound the way West African English says it; that is an approximation, checked for clear words by speech recognition but not by a Nigerian ear, and the recorded lines must come from African speakers. The opening and the credits both say so. To replace them, save recordings as `public/audio/voice/opening1.mp3` to `opening12.mp3`, put their lengths in `src/config/voice.ts` and set `TEMPORARY_VOICE` to false.

## Rebuild

    python3 -m venv v && v/bin/pip install numpy scipy soundfile lameenc pillow
    v/bin/python art/audio/bake.py <folder for the downloads>

To replace a sound, change its recipe in `bake.py`. To add one of your own, put the file in the downloads folder and add a recipe and a source line, with its licence.
