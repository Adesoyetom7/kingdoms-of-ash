# The Ashbound Soldier

Once the royal infantry of Ade's father. The Ash took them at their posts, and they still hold them. They are the common enemy of the Fallen Homeland, and the first test of everything Ade can do.

**Try it:** title screen or pause menu, *Ashbound trial*: one soldier, then two, three and five. The training ground (T) sets up any single attack, slows time, and shows the soldier's mind in the read-out (F3).

## Files

| What | Original | In the game |
| --- | --- | --- |
| Soldier, 1.8 m, 80 bones, 14 clips | `ashbound_soldier.glb` | 3.3 MB, 24,244 triangles |
| Ashbound Blade, 0.85 m | `ashbound_blade.glb` | 0.4 MB, 860 triangles |
| Fallen Sun Shield, 0.65 m | `fallen_sun_shield.glb` | 0.8 MB, 2,674 triangles |

The originals are never touched. `npm run optimize:ashbound -- <folder with the originals>` writes the lighter copies to `public/models/private/`, which is not in the public repository. No geometry is removed. Without the files the game runs with an older soldier body.

The copies carry one added texture each: a mask of the painted fractures and the eyes, so that only those can glow (under 0.6% of each surface).

One load serves every soldier. Geometry, textures and clip tables are shared; each soldier has its own skeleton, its own moment in its own clip, and its own light.

## Which clip plays when

All in `src/config/ashbound.ts`.

| Doing | Clip |
| --- | --- |
| At his post | Idle |
| Alert, circling, guarding | opening of Sword_and_Shield_Alert_Turn_Left, with the shield arm added |
| Walk, chase | Walking, Running |
| Slash, answer from behind the shield | Right_Hand_Sword_Slash |
| Heavy | one swing cut from Reaping_Swing |
| Double and triple | Triple_Combo_Attack, cut at each blow |
| Blow caught on the shield | Sword_Parry_Backward, first half |
| Parried, or guard beaten open | Sword_Parry_Backward, whole, with the shield thrown wide |
| Struck | Hit_Reaction_1 from the front, Hit_Reaction from the side |
| Posture broken | Dead, as far as the knees, and held there |
| Finished, killed | the rest of Dead |
| Thrown down, getting up | Knock_Down, Arise |

- **Root motion** is taken out of every clip. The rules move the body; the clip only poses it. Feet are then matched to the ground.
- **Cross-fades** start from the pose on screen, so anything may interrupt anything without a snap. Lengths are in `ASHBOUND_FADES`.
- **Contact:** each clip is stretched so its strike falls exactly in the rules' strike, and the hit test sweeps the recorded path of the real blade. After changing a clip or the grip, run `npm run bake:blade`.

## Blade and shield

`src/config/weapons.ts` holds position, turn and scale for each. The blade hangs from the right hand bone, the shield from the left forearm. The clips were performed without a shield, so `BRACE` in `ashbound.ts` says how far the arm brings it across: raised in guard, half in a wind-up, out of the way in a strike.

## The mind

`src/sim/enemy.ts`, used by every enemy. `MODES` lists which mode may follow which, and a test holds the game to it.

idle or patrol → suspicious → alerted → pursuit → positioning → preparing → attacking → recovering. From positioning he may guard. Any blow makes him staggered. If Ade is lost he searches the last place he saw Ade, then returns home.

- **Sight:** 13 m, 60° to either side. **Hearing:** 3.4 m, doubled when Ade sprints. Solid walls stop both. Certainty builds faster up close and slower when Ade walks.
- **Way-finding** (`src/sim/nav.ts`): a half-metre grid read from the level's own walls as it is needed, so a new level needs no preparation.
- **He never** homes in during a lunge, turns quickly in a swing (2.6 radians a second, and not at all near the strike), or starts a blow out of reach.

## Shield

When Ade swings at him he raises it 4 times in 10, at most once in 5 seconds, and holds it for about a second. It stops up to two light blows, each still costing him 60% of the posture. Then he either opens up or answers with one readable slash. A heavy, riposte or counter beats it open. It does not cover his sides or back.

## Balance

`src/config/enemies.ts` and `attacks.ts`.

| | |
| --- | --- |
| Health, posture | 60, 50 |
| Light blows, heavy | 8 (10 for the last of three), 14 |
| Chase | 3.9 m/s; Ade jogs at 4.3 and sprints at 6.7 |
| Warning before a blow | slash 0.66 s, heavy 1.0 s, later blows of a string 0.42 s or more |
| Open after a blow | 0.8 to 1.25 s |
| Posture lost to a perfect parry | 24: a parry and riposte nearly break him, and one more cut does |

## Groups

`GROUP` in `src/config/tuning.ts`.

- **Permission to attack:** one at a time up to three soldiers, two from four up. Two attacks never start within a second of each other.
- **Turns** go to whoever is near, in view and has waited longest. Nobody attacks through a comrade.
- **The rest** circle, spread out around Ade, and keep apart. The third and later stand further back.

## Looks and sound

`CORRUPTION` in `ashbound.ts` sets the glow: low on the road, brighter in a fight, a flare as a heavy gathers, guttering when his posture breaks, out when he dies. Embers are one or two a second. A dead soldier lies for a second, then burns away to crimson-edged ash. Shield, plate, footsteps and falls each have their own sound.

## Known limits

- **No shield in the clips.** The shield arm is posed by code. In the fastest part of a swing the shield follows the clip and can tilt flat for a moment.
- **No heavy attack clip.** Reaping_Swing is a scythe move; one swing of it stands in.
- **No raised-guard clip that suits a shield.** Sword_Parry crosses the sword in front of the body, straight through it, so the guard is built from the alert stance.
- **No clip for circling sideways.** He walks with his hips turned.
- **Cloth:** the red war-skirt has bones but no animation. It hangs on springs and can brush through armour in a hard fall.
- **Broken posture** borrows the first half of the death clip.
- The brute and the Guardian still use older bodies and hit by reach, not by blade.

A sword-and-shield set with a shield block, a shield bash, a heavy overhead and a sidestep would remove most of these.

## Tests

`npm test`; the soldier's are in `tests/ashbound.test.ts`: figures, contact timing and distance, parry, dodge, guard and guard break, falls, senses through walls, way-finding, allowed modes, and groups of 1, 2, 3 and 5.
