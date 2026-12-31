# Sound

Every sound in the game is cut from real recordings. Nothing is synthesised any more.

- **Source.** 97 recordings from Freesound, fetched through the FSD50K research collection. Only clips whose makers released them as **CC0 1.0** (public domain, no credit required, commercial use allowed) are used; `art/audio/bake.py` stops if a clip has any other licence. The full list with links and names is in `art/audio/sources.md`. The game credits thank Freesound and FSD50K anyway.
- **Bank.** `public/audio/sounds.mp3` holds all takes end to end. `src/config/soundBank.ts` says where each one starts. Both are written by the bake script; do not edit them by hand.
- **Layers.** A sword hit is a blade edge, a body thump and, on armoured soldiers, a separate mail or plate layer chosen by the force of the blow. Clash, shield, parry and guard break each have their own recordings.
- **Variation.** Most sounds have 3 to 6 takes. The same take never plays twice in a row, and each play shifts pitch and level a little (`vary` in `src/audio/audio.ts`).
- **Timing.** Swings are placed so that their loudest moment meets the contact frame. Hits, blocks and parries play on the simulation event of the contact itself. Footsteps play when a sole meets the ground, with separate takes for earth and stone.
- **Place.** Cues are panned to where they happened, lose treble with distance, and share one outdoor room.

## Rebuild

    python3 -m venv v && v/bin/pip install numpy scipy soundfile lameenc pillow
    v/bin/python art/audio/bake.py <folder for the downloads>

To replace a sound, change its recipe in `bake.py`. To add one of your own, put the file in the downloads folder and add a recipe and a source line, with its licence.
