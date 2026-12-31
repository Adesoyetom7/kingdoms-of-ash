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

**Combat.** An attack is data in `config/attacks.ts`: windup, active and recovery times, damage, posture damage, reach, arc, lunge, hit-stop. Animations key their poses to the same phases, so changing a number retimes the hit and the picture together. Presses are remembered for 0.24 s while Ade is committed to a move.

**Posture.** Hits and parries fill an enemy's posture. When it breaks, `E` performs an execution. A parry has a 0.19 s window that shrinks to 0.07 s when block is tapped repeatedly. A blow that opens with a red glint ignores block and parry and has to be dodged. A dodge at the last moment slows time briefly.

**Enemies.** One brain in `sim/enemy.ts` runs patrol, notice, approach, circle, attack and return. `config/enemies.ts` gives each kind its temperament. Only a limited number attack at once.
- *Ashbound Soldier*: quick, readable cuts, breaks easily.
- *Corrupted Brute*: slow, long reach, unblockable slam.
- *The Exiled Guardian*: two phases, chained and delayed strikes, needs two executions.

**Characters.** Ade, Oathkeeper and the three enemies are rigged GLB files built by the scripts in `art/`. The game loads any humanoid GLB, maps its bones, and retargets motion onto it. Oathkeeper is its own model on the hand bone. Built-in motion is authored as poses and blended on springs, with foot planting and simulated cloth. Outside clips replace it slot by slot. See [CHARACTERS.md](CHARACTERS.md).

**World.** `level/fallenHomeland.ts` lists the area as data and `level/colliders.ts` gives each piece its collision. `render/world` draws it: `architecture.ts` holds the building pieces, `kit.ts` turns level data into them, `backdrop.ts` the distant citadel, falls and sky, and `foliage.ts` the grass and acacias. One material blends twelve scanned surfaces, so most of the area draws in a few batches.

**Progression.** `sim/progress.ts` reads the level's triggers and interactables, and owns objectives, checkpoints, the gate, the arena seal and cutscenes. Adding a story beat means adding data.

**Look.** Height fog that glows toward the sun, one shadowed sun, bronze reflections taken from the sky, then bloom, tone mapping, vignette and grain. Edges are smoothed with MSAA. Each shader discards invalid pixels before bloom can spread them. All shaders are compiled while loading, and resolution never changes by itself.

## Tuning feel

Start in `config/tuning.ts` for movement, dodge, parry, hit-stop and camera, `config/attacks.ts` for timing and damage, and `config/enemies.ts` for aggression.

`tools/lab.ts` opens at `/lab.html` and plays any animation in isolation, for example `/lab.html?kind=brute&attack=bruteSlam`. `scripts/playtest.mjs` drives the real game headlessly and takes screenshots.

## Known limits

- It has been tested in headless Chromium with software rendering, and not on a physical graphics card. Frame rate on a real Mac is unmeasured. Pause to change Graphics or show the frame rate.
- Difficulty was checked by an automated player, not by people. Expect to adjust it.
- Sound is synthesised and was checked for function, not by ear.
- Characters are built by script from a MakeHuman base body and sculpted armour. They follow the reference sheets but are not a hand sculpt, and there is no lip sync, voice acting or finger animation.
- All motion is still the built-in set until outside clips are added.
- General Tayo Odafe is not built. The slice ends with the Exiled Guardian.
- There is one execution animation, shared by every enemy.
- Checkpoints last for the session. Closing the page starts over.
- Enemies steer around obstacles locally. There is no navigation mesh, so a larger or more tangled region needs one.
- Keyboard, mouse and gamepad only. No touch controls and no key rebinding.

## What to build next

1. **Tune with players.** Watch a few people play the first soldier, the brute and the Guardian, then adjust parry window, damage and camera before adding content.
2. **Spiritual abilities.** Add a spirit resource beside stamina and one ability. Abilities can reuse `AttackDef` and the event stream. The perfect dodge and full posture are natural ways to earn it.
3. **Amara.** An `Actor` with a companion brain beside the enemy one. Targeting assumes a single hero (`sim.hero`), and that is the first thing to generalise.
4. **Save and load.** Progress is already one small object.
5. **Larger regions.** The level is a data file, so the next step is loading and unloading chunks, plus navigation.
6. **Captured animation.** Fill the slots in `config/animations.ts`, locomotion and the sword combo first.
