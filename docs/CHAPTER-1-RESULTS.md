# Chapter I: what was built, measured and left open (2027-01-01)

## The road, in order
25 objectives, 15 checkpoints, 34 enemies (13 unarmed stragglers, 18 soldiers, the Commander, the Brute, the General).
1. Awakening: opening text, title card, unarmed fights that grow from one straggler to an ambush.
2. Forgotten Hunter: camp, bow, three gourds to strike. The way on stays barred until all three are hit.
3. Silent Approach: guarded passage, then a lone guard whose Ashbound Blade is earned.
4. The Ashbound Commander, then the Royal Passage and the Corrupted Brute (only after the first sword).
5. Ancestral Sanctuary, the Oathkeeper, the blessing with Ancestral Wrath, and barriers that need it.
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
Brute: 480 health, 210 posture, hits of 22 to 40. Commander: 280 health, 100 posture, see below.

## Tests
149 automatic checks. They include a play-through from a new game at high and low skill, resuming from every checkpoint a run reaches and meeting the next objective, and losing to the Commander and the General and fighting them again.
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

## Commander hotfix (2027-01-01)

Health lost is after Ade's armour. Times are seconds.

| | Before | Now |
|---|---|---|
| Health / posture | 540 / 190 | 280 / 100 |
| Posture regained a second | 11 | 7 |
| Cut | 14.4, wind-up 0.54 | 12, wind-up 0.62 |
| Three-blow string | 12.8 + 12.8 + 18.4 = 44 | 8 + 8 + 8 = 24 |
| Gap to the second blow of it | 0.50 | 0.72 |
| Kick, and answer from the shield | 12.8 | 10 |
| Leaping overhead | 27.2, wind-up 1.12, recovery 1.35 | 22, 0.90, 1.8 |
| Rising cut | 20.8, wind-up 0.84, recovery 1.0 | 22, 0.86, 1.6 |
| Rest between attacks, first and second half | 0.45 to 1.0, 0.3 to 0.75 | 0.6 to 1.2, 0.5 to 1.0 |
| Taken off that rest by each blow he takes | 0.3 | 0.2 |
| Can be interrupted | never | by a heavy blow in a wind-up, a light one early in it, at most every 4 s, never a red attack |
| A parry ends his string | no | yes |
| Health and draughts at the War Gate | at least 150 of 250, 3 | 250, 5, and again after every defeat |

Found: no swing ever struck Ade twice. He and his guards could bring blows down together, and his shield answer ignored the spacing between attackers. Ade could not raise his guard until a stagger had fully ended. Unchanged: his armour (30%), firmness and two guards. His shield goes up a little less often (45% of the swings he sees, was 55%), rests 4 s (was 3.4) and answers half the time (was three quarters). An execution takes 60 health (was 95), because he has less of it.

Scripted players, 12 fights each from 250 health, no draughts needed: `npx vitest run tests/commander.test.ts` holds the rules.

| Player | Before: won, hits, health lost | Now |
|---|---|---|
| Hesitant, never defends | 0 of 12, 17, 278 | 4 of 12, 16, 234 |
| Hesitant, defends about a third of the time | 0 of 12, 17, 281 | 8 of 12, 13, 196 |
| Average, defends half the time | 5 of 12, 17, 264 | 12 of 12, 8, 121 |
| Only attacks, without pause | 3 of 12, 16, 246 | 12 of 12, 7, 88 |
| Defends almost perfectly | 12 of 12, 4, 72 | 12 of 12, 2, 37 |

## Ancestral awakening and the Hollow General (2027-01-01)

Kneeling at the shrine with the Oathkeeper blesses Ade once. It is one entry, `blessing`, in the saved `taken` list. What it gives is set, never added, so kneeling again, dying or loading cannot stack it.

| | Before | After the shrine |
|---|---|---|
| Health, stamina | 250, 150 | 300, 180, both filled, with all 5 draughts |
| Oathkeeper light, heavy | 24, 46 | 45 (fourth blow 55), 75 (held back a little, up to 105; held to the full, 115) |
| Riposte and perfect-dodge counter | 43, 46 | 90 |
| Posture damage (against the plain sword) | x1.2 | x1.5 |
| Stamina spent with it in hand | full | 15 % less |
| G | a short buff that wore off | Ancestral Wrath: 120 damage and 80 posture to everyone within 6 m in front, through guard, armour and shield. 25 s rest |

The sword is unawakened only between taking it and kneeling. The way to the General stays shut until he has knelt and freed the risen guard. Saves from before this (version 2) are carried over: whoever was past the shrine is given the blessing.

The General: 900 health and 250 posture, as before, and the same damage.

| | Before | Now |
|---|---|---|
| Share of a blow his armour takes | 40 % | 35 % |
| Parrying the first cut of his two-cut string | the second came anyway | ends it |
| Wind-up of the second blow of the fury | 0.42 s | 0.52 s |
| Wind-up of his answer to a guarded blow | 0.46 s | 0.58 s |
| Wait between attacks (calm, second, third stage) | 0.55-1.15, 0.45-1.0, 0.25-0.7 s | 0.45-0.9, 0.35-0.8, 0.2-0.55 s |
| Wrath | none | staggers him 1.1 s in the middle of any blow |

Simulated fights, not people. Before: 8 each, 250 health. Now: 12 each, blessed.

| Player | Before: won, seconds, health lost | Now |
|---|---|---|
| Hesitant, never defends | 0 of 8, 50, 345 | 6 of 12, 51, 305 |
| Hesitant, defends about a third of the time | 0 of 8, 57, 332 | 11 of 12, 52, 256 |
| Average, defends half the time | 3 of 8, 67, 326 | 11 of 12, 42, 181 |
| Only attacks, perfect aim, never defends | 0 of 8, 46, 266 | 12 of 12, 35, 163 |
| Near perfect | 8 of 8, 47, 31 | 12 of 12, 29, 8 |

No swing registered twice and no two hits came closer than 0.75 s in any of these. Tests: `tests/awakening.test.ts`.

## Resurrection of the Hollow (2027-01-01)

The General was too easy for a blessed Ade. Ancestral Wrath is unchanged. All values are in `RESURRECTION`, `src/config/enemies.ts`.

| | Value |
|---|---|
| Begins | the first time he reaches 40 % health, once in each fight |
| Nothing takes him lower before it | a blow past 40 % stops there, Wrath included |
| Health | fills to 70 % (630 of 900) between 1.7 and 3.6 s |
| Posture and stamina | restored in full |
| Length | 5.4 s. He cannot be hurt, and he does not hurt Ade |
| After it | attacks 15 % quicker, 20 % less damage from ordinary blows and arrows. Wrath and finishers are not reduced |
| New combination | reaping cut, triple cut, charged slam. The last is red: 1.3 s wind-up, dodge it, then 1.75 s to strike back (both 15 % shorter at his new speed) |
| Starts over | when Ade falls, or the fight is left |

Simulated fights, not people: 12 each, blessed Ade.

| Player | Won before | Won now | Now, drinking while he rises | Now, without Wrath |
|---|---|---|---|---|
| Hesitant, never defends | 6 | 0 | 4 | 0 |
| Hesitant, defends about a third of the time | 11 | 2 | 7 | 0 |
| Average, defends half the time | 11 (42 s) | 9 (66 s) | 11 | 9 |
| Only attacks, never defends | 12 | 5 | 6 | 0 |
| Near perfect | 12 | 12 | 12 | 12 |

The most damage taken in any three seconds rose from 56 to 67, of Ade's 300. To ease him, lower `to`, `resist` or `attackSpeed`. Tests: `tests/resurrection.test.ts`.
