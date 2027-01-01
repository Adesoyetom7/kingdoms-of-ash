# Chapter I: what was built, measured and left open (2027-01-01)

## The road, in order
25 objectives, 15 checkpoints, 34 enemies (13 unarmed stragglers, 18 soldiers, the Commander, the Brute, the General).
1. Awakening: opening text, title card, unarmed fights that grow from one straggler to an ambush.
2. Forgotten Hunter: camp, bow, three gourds to strike. The way on stays barred until all three are hit.
3. Silent Approach: guarded passage, then a lone guard whose Ashbound Blade is earned.
4. The Ashbound Commander, then the Royal Passage and the Corrupted Brute (only after the first sword).
5. Ancestral Sanctuary, the Oathkeeper, Ancestral Awakening and barriers that need it.
6. Warfield, Bronze Gate, Throne Court, the Hollow General, his last words, end of the chapter.

Levels live in `src/level/acts/`, objectives in `src/sim/quest.ts`, story text in `src/config/story.ts`.

## The Hollow General
| Move | Clip | Damage | Phase |
|---|---|---|---|
| Two-cut string | Weapon_Combo | 20, 22 | I, II |
| Cleave | Triple_Combo_Attack | 24 | I, III |
| Counter from his guard | Triple_Combo_Attack | 20 | all |
| Reaping sweep | Reaping_Swing | 25 | I, II |
| Kick | Spartan_Kick | 18 | all |
| Rising slash | Charged_Upward_Slash | 32 | II, III |
| Ground slam with shockwave | Charged_Ground_Slam | 38, unblockable | II, III |
| Judgment leap | Sword_Judgment | 45, unblockable | II, III |
| Three-cut fury | Weapon_Combo | 20, 20, 30 | III |

900 health, 250 posture, changes at 70 % and 30 % with Sword_Shout. Crownslayer is kept at 2.1 m: it clears the floor and his body in the poses looked at, so the 1.9 m cut was not needed. It sits on the right hand bone; the left hand closes on the grip by IK at 26 cm below the right, and lets go when a clip's arm cannot reach. Grip, offsets and second hand: `src/config/weapons.ts`. Trims per move: `src/config/ashbound.ts`.
Brute: 480 health, 210 posture, hits of 22 to 40. Commander: 540 health, 190 posture, hits of 16 to 34.

## Tests
136 automatic checks. They include a play-through from a new game at high and low skill, resuming from every checkpoint a run reaches and meeting the next objective, and losing to the Commander and the General and fighting them again.
A scripted player that never explores and never reads finishes in 8 to 9 minutes of game time. It takes 110 to 880 damage depending on how often it reacts. How long a person takes has not been measured.

## Performance
| View | Triangles | Draw calls |
|---|---|---|
| Shelter | 1.00 M | 170 |
| Hunting camp | 0.91 M | 169 |
| Commander's yard | 1.00 M | 162 |
| Sanctuary | 1.20 M | 184 |
| Throne Court | 0.73 M | 95 |

The version before drew 1.5 to 1.6 M on the owner's Mac at 49 to 50 frames a second. These counts come from a machine without a graphics card, so the frame rate itself, including in the three phases of the General, still has to be read on a real one (Settings, show frame rate).
Savings: shadows are cast by simplified outlines, distant bodies use one too (`src/render/world/lighten.ts`), pebbles and far ground are thinner, and far stonework has one more level.

## Still open
- Narration. The Nigerian voice model was used as approved, but many of its takes of the new lines could not be understood, so none are in the game. Lines switch on by adding an mp3 and its length to `src/config/voice.ts`.
- Trees, houses in the distance and the earthen towers are made in code. Models that would improve them: acacia (two or three forms), baobab, dead thorn tree, thorn bush, low dry grass clump, earthen tower house, market stall, palisade section, throne, carved door.
- Animation wanted: a Commander shield bash, a General two-handed idle and walk with the sword held, a kneeling death for the General, a shield block for soldiers.
