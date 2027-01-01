# Architecture

## The one rule

`src/sim` decides what happens. Everything else shows it.

```
keyboard, mouse, pad ─► input ─► InputFrame ─► sim (fixed 60 Hz) ─► actors + events
                                                                      │
                      game.ts reads both each frame and passes them to ┤
                                                                      ├─► render  (three.js)
                                                                      ├─► audio   (Web Audio)
                                                                      └─► state   (zustand) ─► React HUD
```

The simulation imports no React and no three.js. It therefore runs in Node, which is how the tests play the whole slice in about two seconds. Rendering interpolates between the last two simulation steps, so combat timing does not depend on frame rate.

React draws the interface only. The 3D frame, floating enemy bars and lock-on mark never go through React.

## Where things are

| Folder | Holds |
| --- | --- |
| `src/config` | Every tuning number, attack, enemy, story line and lighting value |
| `src/level` | The Fallen Homeland as data: terrain, structures, spawns, triggers, cutscenes, checkpoints |
| `src/sim` | Movement, combat, enemy AI, progression, and a bot that can play the game |
| `src/render` | Characters, world, effects, camera. `stage.ts` owns the scene |
| `src/audio` | All sound and music, synthesised at run time |
| `src/input` | Devices to one `InputFrame` |
| `src/ui`, `src/state` | HUD and screens, and the small store they read |
| `src/game.ts` | The conductor: loading, screens, and events to picture, sound and words |

## Main systems

**Combat.** Ade's and the soldiers' blows are decided by the path of the real blade, recorded from the animation (`heroBlade.json`, `ashboundBlade.json`) and swept through each step (`sim/bladeSweep.ts`). The brute and the Guardian still use a reach and an arc. An attack is data in `config/attacks.ts`: windup, active and recovery times, damage, posture damage, reach, arc, lunge, hit-stop. Animations key their poses to the same phases, so changing a number retimes the hit and the picture together. Presses are remembered for 0.24 s while Ade is committed to a move.

**Posture.** Hits and parries fill an enemy's posture. When it breaks, `E` performs an execution. A parry has a 0.19 s window that shrinks to 0.07 s when block is tapped repeatedly. A blow that opens with a red glint ignores block and parry and has to be dodged. A dodge at the last moment slows the enemies while Ade keeps full speed.

**Time.** `sim/timeDilation.ts` is the only code that changes the speed of time: hit-stop, slow motion, and the bent time of a perfect dodge. Amounts are in `TIME` in `config/tuning.ts`.

**Impact.** `config/impact.ts` is one table for shake, camera push, sparks, dust, debris, flash and recoil per kind of contact. `stage.ts`, `cameraRig.ts` and `game.ts` read it.

**Sound.** `audio/audio.ts` is the one manager; `director.ts` picks the music state, `soundtrack.ts` plays it, `mixer.ts` holds the volumes. See `AUDIO.md` and `NARRATION.md`.

**Abilities.** `sim/abilities.ts` holds Ancestral Wrath (struck as the attack `wrath`, unlocked by `progress.bless()`) and hooks for Veil Shift, Spirit Breaker, Ancestral Echo and a shared attack with Amara. Only Ancestral Wrath has a performance; the rest are not unlocked in the story.

**Enemies.** One state machine in `sim/enemy.ts` runs every enemy: idle, patrol, suspicious, alerted, pursuit, positioning, preparing, attacking, guarding, staggered, recovering, returning, dead. `config/enemies.ts` gives each kind its temperament, `GROUP` in `config/tuning.ts` shares out permission to attack, and `sim/nav.ts` finds a way round walls. See [ASHBOUND.md](ASHBOUND.md).
- *Ashbound Soldier*: quick, readable cuts, breaks easily.
- *Corrupted Brute*: slow, long reach, unblockable slam.
- *The Exiled Guardian*: two phases, chained and delayed strikes, needs two executions.

**Characters.** Ade and Oathkeeper are the official models, driven by their own animations (`render/character/native`, see [ADE.md](ADE.md)). So is the Ashbound Soldier, on the same body system ([ASHBOUND.md](ASHBOUND.md)). The brute, the Guardian and the stand-ins are rigged GLB files built by the scripts in `art/`. The game loads any humanoid GLB, maps its bones, and retargets motion onto it. Oathkeeper is its own model on the hand bone. Built-in motion is authored as poses and blended on springs, with foot planting and simulated cloth. Outside clips replace it slot by slot. See [CHARACTERS.md](CHARACTERS.md).

**World.** `level/fallenHomeland.ts` lists the area as data and `level/colliders.ts` gives each piece its collision. `render/world` draws it: `architecture.ts` holds the building pieces, `kit.ts` turns level data into them, `backdrop.ts` the distant citadel, falls and sky, and `foliage.ts` the grass and acacias. One material blends twelve scanned surfaces, so most of the area draws in a few batches.

**Progression.** `sim/progress.ts` reads the level's triggers and interactables, and owns objectives, checkpoints, the gate, the arena seal and cutscenes. Adding a story beat means adding data.

**Look.** Height fog that glows toward the sun, one shadowed sun, bronze reflections taken from the sky, then bloom, tone mapping, vignette and grain. Edges are smoothed with MSAA. Each shader discards invalid pixels before bloom can spread them. All shaders are compiled while loading, and resolution never changes by itself.

## Tuning feel

Start in `config/tuning.ts` for movement, dodge, parry, hit-stop and camera, `config/attacks.ts` for timing and damage, and `config/enemies.ts` for aggression.

`tools/lab.ts` opens at `/lab.html` and plays any animation in isolation, for example `/lab.html?kind=brute&attack=bruteSlam`. `scripts/playtest.mjs` drives the real game headlessly and takes screenshots.

## Known limits

- It has been tested in headless Chromium with software rendering, and not on a physical graphics card. Frame rate on a real Mac is unmeasured. Pause to change Graphics or show the frame rate.
- Difficulty was checked by an automated player, not by people. Expect to adjust it.
- **The screen going black.** One broken pixel (NaN or infinity) in the 3D picture is enough for bloom to turn the whole screen black while the bars stay. `render/effects/cleanFrame.ts` runs before bloom and fills broken pixels from their neighbours; it tests the bits, because Mac drivers may remove `isnan`. In `#dev`, `koa.broken()` counts broken pixels in a frame. The camera also recovers by itself if it is ever given nonsense, and the game waits and says so if the browser takes the graphics card away. It was seen on the person's Mac and reproduced here only by putting a broken patch in the scene, so the exact source on the Mac is not proven.
- **People in cutscenes.** A scene can borrow the level's own soldiers (`who` in a `SceneAct`); they go back to their posts when it ends or is skipped, and no trigger counts while a scene runs.
- Sound is cut from recordings and was checked by measurement, not by ear. The opening's narration is a temporary synthetic reading ([AUDIO.md](AUDIO.md)).
- Characters are built by script from a MakeHuman base body and sculpted armour. This is true of the Guardian, and of the brute, which is not in the level at the moment. Limits of the official Ade are in [ADE.md](ADE.md).
- The brute and the Guardian still move with the built-in motion set.
- General Tayo Odafe is not built. The slice ends with the Exiled Guardian.
- There are two executions: one for ordinary enemies, one for the Guardian.
- Checkpoints last for the session. Closing the page starts over.
- Way-finding searches a half-metre grid up to 1,600 cells at a time. A much larger region would want a baked navigation mesh.
- Keyboard, mouse and gamepad only. No touch controls and no key rebinding.

## What to build next

1. **Tune with players.** Watch a few people play the opening, the market fight and the Guardian, then adjust parry window, damage and camera before adding content.
2. **Spiritual abilities.** The hooks are in place. Add a spirit resource beside stamina, and give the powers after Ancestral Wrath their rules.
3. **Amara.** An `Actor` with a companion brain beside the enemy one. Targeting assumes a single hero (`sim.hero`), and that is the first thing to generalise.
4. **Save and load.** Progress is already one small object.
5. **Larger regions.** The level is a data file, so the next step is loading and unloading chunks, plus navigation.
6. **Brute and Guardian.** The soldier now has an official body and clips. The other two are the weaker side of their fights until they do too.
