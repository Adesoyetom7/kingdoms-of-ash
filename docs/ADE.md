# The official Ade and Oathkeeper

## The files

| | Ade | Oathkeeper |
| --- | --- | --- |
| Master (never changed) | `ade_exile_animated.glb`, 18.9 MB | `oathkeeper.glb`, 7.6 MB |
| Runtime copy | `public/models/private/ade-exile.glb`, 4.6 MB | `public/models/private/oathkeeper.glb`, 1.8 MB |
| Geometry | 7,188 triangles, 64 joints | 668 triangles, 527 vertices |
| Made by | `npm run optimize:ade -- <master>` | `npm run optimize:oathkeeper -- <master>` |

`public/models/private` is ignored by git, because this repository is public. The masters are in the project's shared files. Without the runtime copies the game uses an older body and sword, and nothing else changes.

The Ade step keeps all 32 clips, 3 textures and 64 joints. It checks itself by comparing every joint in every clip with the master: the largest difference is 0.02 mm. The Oathkeeper step leaves the geometry alone, compresses the textures, and adds one new texture, the engraving mask.

**Licence.** Ade was first made on Meshy's free plan, so the credits screen carries the CC BY 4.0 line. Keep it while that model is used, unless its licence is changed to Private in the Meshy account. Oathkeeper was made on a paid plan with a Private licence and needs no credit.

## How Ade is driven

```
sim (60 Hz): state, attack, time ─► HeroAnimator: which clip, which second ─► pose ─► breath, lean, gaze ─► feet ─► sword
```

- `config/heroMotion.ts` is the mapping. Every number about a clip is there.
- Clips are sampled at the time the simulation dictates, so a hit and its picture cannot drift apart.
- The clip's own travel is removed. Only the physics capsule moves Ade, so nothing is counted twice.
- Changing move keeps the difference between the old and new pose and lets it fade, so any move can follow any other without a pop. Fade times are in `FADES`.
- A foot that carries weight is held still on the real ground and follows stairs and slopes. Typical (median) slip on flat ground while a foot is planted: 0.001 m/s walking, 0.03 m/s running and 0.36 m/s sprinting, where top speed is 6.7 m/s.
- The three.js loader strips the colon from bone names (`mixamorig:RightHand` becomes `mixamorigRightHand`). Config uses the original names and the code handles it.

## Animation mapping

| Clip | Used for |
| --- | --- |
| Idle | Standing out of combat |
| Walking, Running, RunFast | Walk, jog, sprint, blended by speed. Strafing turns the legs under a level torso |
| Unsteady_Walk | Walking below 25% health |
| Sword_and_Shield_Alert_Turn_Left | Combat stance (its first quarter second, a still low guard) |
| Right_Hand_Sword_Slash | Light attack 1 |
| Triple_Combo_Attack | Light attacks 2, 3 and 4, and the counter after a perfect dodge |
| Reaping_Swing | Heavy, the wide heavy inside a chain, the riposte after a parry, and kneeling at the shrine |
| Sword_Judgment | Fully charged heavy, and the execution of the Guardian |
| Attack | Sprinting lunge, and the ordinary execution |
| Sword_Parry | Holding guard |
| Sword_Parry_Backward | The deflection, and taking a blow on the guard |
| Dodge_and_Counter | The weave that opens the counter |
| Roll_Dodge, Quick_Step_and_Spin_Dodge, Stand_Dodge | Forward roll, sidestep, backstep |
| Hit_Reaction, Hit_Reaction_1, Hit_Reaction_to_Waist | Hit from the side, from the front, heavy hit |
| Knock_Down, then Arise | Knocked to the ground and getting up |
| Dead | Death, once, then the checkpoint. Its first second is also the guard break |
| Basic_Jump, Jump_Run | Jump and leap, running landing |
| Jump_and_Grab_Wall, climbing_up_wall, Jumping_Down | Climbing and dropping |
| Sword_Shout | Ancestral Awakening |
| victory | Mapped, not used: a cheer does not suit the ending |
| Jump_Down_from_Wall, Jump_Over_Obstacle_inplace | Not used. The level has no place for them yet |

Long clips are cut to the part that matters, so no attack makes the player wait. For example, the heavy is 1.1 s of a 5.9 s clip.

## Oathkeeper in the hand

Everything is in `config/weapons.ts`.

- `points` are places in the model's own coordinates: `grip`, `bladeBase`, `bladeTip`, and which way the flat faces. The file's origin is its middle and its tip points down. The code brings `grip` to the hand and turns the blade, so the file is not altered.
- `hand` is the hold: bone (`mixamorig:RightHand`), position, direction of blade and flat, extra `turn` in degrees, `scale`.
- `sheath` is a place on the back for when drawing and sheathing clips exist. `setDrawn()` already moves the sword.
- `bladeBase` and `bladeTip` become real attachment points on the sword. Trails, sparks and hit tests all use them.
- Fingers are closed on the handle, because several clips were performed with an open hand.
- When no blow is landing, the wrist gives way to keep the blade out of the legs and trunk (`keepClear` in `nativeView.ts`, the body Ade shares with the soldiers).

**Changing the hold.** In the training ground press T, then Sword fitting. Move the sliders, copy the line it prints into `hand`, and run `npm run bake:blade`. The sliders change the picture at once. Hit detection uses the recorded path, so it follows only after the bake.

**Glow.** `scripts/emission-mask.py` finds the painted golden veins, runes and the emblems on the guard, and nothing else: 3.6% of the texture. `glow` sets the brightness at rest, on a powerful blow, after a perfect dodge and during a spiritual ability.

## Combat timing

Times and damage are in `config/attacks.ts`, windows in `config/tuning.ts`.

| | |
| --- | --- |
| Presses remembered | 0.24 s |
| Parry window | 0.19 s, falling to 0.07 s if block is tapped repeatedly |
| Riposte after a parry | light attack within 0.9 s |
| Perfect dodge | the blow arrives in the first 0.26 s of the dodge |
| Bent time | enemies at 20% speed for 1.0 s, Ade at full speed, then 3.5 s before it can happen again |
| Counter after it | light attack within 1.3 s |

A blow cuts at most once per target per swing. The blade is tested four times in every simulation step, so a fast cut cannot pass through a foe between frames. Heavy attacks break a block. Death, return, pause, cutscenes and entering or leaving training all restore ordinary time.

`config/impact.ts` sets how every contact looks and feels. Camera shake also has a slider in the game's settings.

## Training ground

From the title or the pause screen. Same rules, same place, no story.

- **T** opens the drills: which foe, how many, which single attack it repeats, speed of play down to 5%, endless health or stamina, badly wounded, knock Ade down, break the foe.
- **F3** shows state, phase, clip, playback time, blend, stamina, health, open windows, speed, target, time scale and picture cost. It works in the story too.
- **Blade and bodies** draws the visible blade in white, the blade the rules use in red while it can cut, and each body in blue.

`/motion.html` lays any move out frame by frame while developing, for example `/motion.html?do=light@0,dodge@0.5&foe=soldier&n=12`. It also prints foot slip and how far the blade enters the body.

## Tests

`npm test` runs 50 checks: combat rules, blade sweep, parry and dodge windows, time returning to normal, training drills, and two automated playthroughs of the whole story. In the built game, a browser script pressed the real keys for jump, attack, dodge, ability, drills, sword fitting, read-out and pause, with and without the official models.

Not tested: frame rate on a real Mac (all runs used software rendering), the sound by ear, and difficulty for a person.

## Known limits

- Sprinting feet still slip slightly, see above.
- The blade grazes the left thigh for about 2 frames in the forward roll, and the left forearm for 1 frame as the heavy recovers. No other move tested touches the body.
- The brute and the Guardian still hit by reach and arc. The Ashbound Soldier hits with the path of his real blade (docs/ASHBOUND.md).

## Known limits of the models

- At 7,188 triangles Ade holds up well at play distance. In close-ups the outline of hair, scarf, shoulders and ears shows corners.
- The face cannot move: the file has no blink, jaw or expression controls.
- The front panel of the robe has no bones of its own, so it stretches between the legs in wide stances. The side and back panels are moved by a small cloth simulation.
- Some hair is attached to the upper back and stretches a little when the head turns far.
- Sword_Parry has no strike in it, Dodge_and_Counter is a bare-fisted boxing move, and the hit reactions were performed without a sword. The game works around each of these.
- There are no clips for drawing, sheathing or drinking.
- Oathkeeper's handle is about 16 cm, enough for one hand.
