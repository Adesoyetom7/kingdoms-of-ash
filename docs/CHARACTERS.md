# Characters, weapons and animation

This page is about the brute, the Guardian and the stand-in bodies. The official Ashbound Soldier is in [ASHBOUND.md](ASHBOUND.md). The official Ade and Oathkeeper are in [ADE.md](ADE.md).

```
art/ (Blender, Python) ─► public/models/*.glb ─► gltf.ts ─► boneMap + rest pose ─► driver ─► screen
                                                                                      ▲
public/animations/*.fbx, *.glb ─► clipLibrary ─► retarget ─► clipPlayer (cross-fade) ──┤
built-in poses (clips.ts, springs) ───────────────────────────────────────────────────┘
```

Gameplay never sees a model or a clip. Timing, reach and damage come from `config/attacks.ts` whichever is showing.

## Replace a character model

1. Export a rigged humanoid as GLB, textures included, and put it in `public/models`.
2. Change `url` for that character in `src/config/models.ts`, and set `height` in metres.
3. Look at it with `npm run dev` at `/lab.html?kind=ade`.

Bones are found by name. Mixamo, Quaternius, Unreal-style and Blender-style names are recognised (`glb/boneMap.ts`). Scale and rest pose, T or A, are worked out from the file. If a file fails to load or is missing a needed bone, that character falls back to a built-in body and the reason is printed in the console.

The cloth panels in `models.ts` are measured for the current body. A model with its own modelled skirt should have `cloth: []`.

## Weapons

A weapon is a separate GLB: origin at the grip, +Z toward the tip. It hangs on the hand bone. `blade` gives where the edge starts and ends, for the sword trail. Oathkeeper is `ade-oathkeeper.glb`. The Guardian's shield uses `offhand`.

## Add outside animations

1. Put the file in `public/animations` as FBX or GLB, with or without skin.
2. Name it in a slot in `src/config/animations.ts`.
3. For an attack, set `hit` to the second in the clip when the blade lands.

```ts
export const CLIPS = {
  ade: {
    run: { file: 'animations/private/run.fbx' },
    'attack:light1': { file: 'animations/private/great-sword-slash.fbx', hit: 0.62 },
    dodge: { file: 'animations/ual1.glb', clip: 'Roll' },
  },
};
```

Paths are relative to `public`. Names after `attack:` are the ids in `config/attacks.ts`. The file and clip names above are examples. An empty slot keeps the built-in motion, so clips can be added one at a time. The clip is warped so its strike meets the gameplay hit, and travel is removed because the simulation moves the character. Cross-fade times are in `FADE`.

**Licence.** Mixamo clips may be used in the game but must not be shared as raw files, and this repository is public. Keep them in `public/animations/private`, which git ignores. Read a pack's own licence before committing it.

## Rebuild the supplied models

Needed only to change them. The game does not run any of this.

- Python with `bpy` 5.3, NumPy and Pillow
- the MakeHuman base data
- the Poly Haven scans named in `art/looks.py`, `art/forge.py` and `art/world.py`, as 1k JPGs

Point the scripts at your copies with the environment variables `MAKEHUMAN` and `MHSKIN` (MakeHuman data and skins), `POLYHAVEN` (scans for characters) and `TEX` (scans for the world).

```sh
python art/build.py ade                      # or soldier, brute, guardian; add --fast for a draft
python art/world.py                          # surface textures
node scripts/pack-models.mjs public/models/ade.glb
```

Pack a file once, straight after building it. Packing an already packed file loses quality.

| Script | Does |
| --- | --- |
| `mh.py`, `people.py` | Base body, proportions and face for each character |
| `skinpaint.py`, `looks.py` | Skin detail, scars, ash corruption, materials |
| `forge.py`, `ornaments.py` | Armour, cloth, hair, weapons and gold work |
| `build.py` | Assembles, skins, bakes and exports |

## Sources

- Base body and skin: MakeHuman, released as CC0.
- Surface scans: Poly Haven, CC0.
- Character and area designs belong to the project owner. The concept and production sheets are deliberately not in this repository.
