# Stealth-action overhaul: results, 1 January 2027

Everything marked "passed" was run on this version. 126 automated checks passed in the final run. They play the real game rules, without a picture. The opening and the whole chapter were also played with the picture on by an automated player.

## Combat and targeting

| Checked | Result |
| --- | --- |
| Every attack lands once, during the strike, from arm's length to a full step away | Passed |
| A light press chains through four different blows from remembered presses | Passed |
| Automatic targeting turns Ade to a foe beside or behind him with no jump in heading | Passed |
| It prefers the foe you push towards, then whoever is about to strike, and never aims through a wall | Passed |
| Hard lock holds until released; switching by hand sticks until that foe dies | Passed |
| Perfect parry opens a riposte; perfect dodge slows the enemy and not Ade, and cannot be chained | Passed |
| With 1, 2, 3 and 5 soldiers, they take turns, keep apart and do not stand idle | Passed |
| A heavy blow taken is followed by a moment in which nobody starts another | Passed |

Starting values from the brief are in: 250 health, 150 stamina, light 25, heavy 45, bare hands 12, bow 30, three heals of 75, 20% reduction.

## Movement and stealth

| Checked | Result |
| --- | --- |
| Walks by default, runs while Shift is held, and spends no stamina on the road | Passed |
| A crouched step is not heard where a run is; nobody sees or hears through a wall | Passed |
| Guards wonder, investigate, search and go home | Passed |
| A takedown is offered only from behind, on someone unaware | Passed |
| No jumping at walls; climbs only at marked ledges, lined up first | Passed |

## Weapons and story

| Checked | Result |
| --- | --- |
| Bare hands, bow, Ashbound Blade, Oathkeeper, in that order, and all kept after death | Passed |
| Bow: aim, draw, loose, one arrow each, head shots, arrows picked up again | Passed |
| The way on is shut until Oathkeeper is taken | Passed |
| Opening runs 60 to 90 s, says every line, and can be skipped without breaking anything | Passed |
| The chapter can be finished by a skilled and by a careless automated player | Passed |

## Environment

Every supplied model is placed. Gates, house, stairs and the raised walk were walked by the automated checks. Ade can enter the shelter; stairs are smooth slopes underfoot. The camera stops at walls and not in archways.

## Speed, 1280 x 720, High

| View | Draw calls | Triangles |
| --- | --- | --- |
| Shelter, looking out | 90 | 1.11 M |
| Fallen Gate | 87 | 0.97 M |
| Village and market | 99 | 1.08 M |
| Warfield | 98 | 1.06 M |
| Throne Court | 106 | 1.06 M |
| Trial, five soldiers | 123 | 1.32 M |

The version before needed 97 to 131 draw calls and 1.10 to 1.45 M triangles. **Frames per second were not measured:** the build machine has no graphics card. Pause, then Frame rate, shows it on your Mac. Your earlier figure was 71 to 82.

## What is still limited

- No clip exists of Ade walking or running with a sword. Code fits the arm to the sword.
- The stealth takedown is temporary, made from his attack clip and the soldier's own hit and death clips.
- The waist cloth's skin weights are not repaired. The clips that stretched it most were cut or avoided.
- Arrows are fused into the quiver model, so the count is on screen and not in the quiver.
- Narration is a temporary synthetic voice. It is labelled in the opening and the credits.
- Sound and music were checked by measurement and not by ear.
- Difficulty was judged by automated players, not people.
- The Guardian, and some older walls and stairs, still use the earlier models.

## Files that would help most

1. Ade with a sword in his right hand: walk, run, strafe left and right, start and stop.
2. A paired stealth takedown: one clip for Ade and one for the soldier, made to match.
3. Soldier clips: shield block, overhead heavy, sidestep.
4. Ade with the waist cloth weighted separately from the legs, or on its own bones.
5. The quiver without arrows.
6. The twelve recorded lines in the voice brief.

Animation mapping: docs/ADE.md in the repository. Sound sources: art/audio/sources.md.
