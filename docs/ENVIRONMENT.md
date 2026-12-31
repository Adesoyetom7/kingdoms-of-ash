# Environment assets

The official gate, wall and pillar are the visual foundation of the Fallen Homeland. The files are private, live in
`public/models/private/` (ignored by git) and are never edited. Without them the level builds itself from the older kit.

## From a master file to the game

1. `npm run optimize:environment -- <folder with the masters>` writes the runtime copies: WebP textures, compressed geometry,
   lighter meshes for distance, and the broken variants (half wall, stump, fallen top), which are cut from the same mesh.
2. `src/config/environment.ts` describes each asset: file, switch distances, footprint, variants, solid shapes, stand-in.
3. `src/level/fallenHomeland.ts` places copies: position, turn, scale, variant, lean, mirror, lying, tone.
4. `src/level/placement.ts` puts each copy on the ground and makes its solid shapes. The game and the tests share it.
5. `src/render/world/assets.ts` draws them.

## Adding an asset

Add it to `scripts/optimize-environment.mjs` and `ASSETS`, then place it with `kind: 'asset'`. Collision comes from the simple
boxes in `ASSETS`, never from the drawn mesh. A gate is two solid sides and a lintel, so the opening stays free.
Use `single(id)` for a copy that moves or reacts by itself. The bronze gate door is its own object and only stands in the frame.

## How it stays fast

- One draw call per shape and detail level, however many copies.
- Copies out of sight are skipped, with a margin so a fast turn shows no gap.
- Only copies within reach of the sun's shadow map are drawn into it.
- `QUALITY.detail` brings the lighter meshes closer on Balanced and Performance.
- Lighter meshes keep the texture seams whole, so the wall cannot go far below 10,000 triangles.

## Measured on 2026-12-31, 1280 x 720, High

| View | Draw calls | Triangles |
| --- | --- | --- |
| Road to the gate | 97 | 1.29 M |
| Fallen Gate | 109 | 1.44 M |
| Market | 116 | 1.42 M |
| Courtyard | 108 | 1.10 M |
| Courtyard, looking back | 131 | 1.45 M |
| Throne Court | 110 | 1.26 M |
| Ashbound trial, last wave | 96 | 1.25 M |

All passes are counted, shadows included. The page downloads 40.3 MB in 22 files. Nothing compiles during play: 41 shader
programs at the start of a full run and 41 at the end. Frame rate has to be read on a real graphics card (Settings, Frame rate).
