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

## Measured on 2027-01-01, 1280 x 720, High

| View | Draw calls | Triangles |
| --- | --- | --- |
| Shelter, looking out | 90 | 1.11 M |
| Fallen Gate | 87 | 0.97 M |
| Village and market | 99 | 1.08 M |
| Warfield | 98 | 1.06 M |
| Warfield, looking back | 95 | 1.04 M |
| Throne Court | 106 | 1.06 M |
| Trial, five soldiers | 123 | 1.32 M |

All passes are counted, shadows included. The version before this one needed 97 to 131 draw calls and 1.10 to 1.45 M triangles. No shader for the world or the characters compiles during play. Frame rate has to be read on a real graphics card (Settings, Frame rate): the build machine has none.
