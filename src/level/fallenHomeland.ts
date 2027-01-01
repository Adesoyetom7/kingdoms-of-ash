import { CITADEL, COURT } from './acts/citadel';
import { PASSAGE } from './acts/passage';
import { ROAD } from './acts/road';
import { SANCTUARY } from './acts/sanctuary';
import { SETTLEMENT } from './acts/settlement';
import { WOOD } from './acts/wood';
import { YARD } from './acts/yard';
import { edges, joinActs } from './build';
import type { LevelDef } from './types';

/**
 * Chapter I, The Fallen Homeland. South to north; progress runs along -Z. Each act is a file of its own:
 *   z   16 .. -73    Awakening            bare hands; the field, the village, an ambush in the market (7)
 *   z  -73 .. -161   The Forgotten Hunter the bow, three gourds, a fight down the lane, a gully crossed by shooting a rope (6)
 *   z -161 .. -238   The Silent Approach  a guarded road with three ways along it; the Ashbound Blade (6)
 *   z -238 .. -276   The Commander's yard (1, and 2 who answer him)
 *   z -276 .. -331   The Royal Passage    the whole bridge, and the Corrupted Brute (2)
 *   z -331 .. -404   The Ancestral Sanctuary (6, then 3 who rise)   the Oathkeeper
 *   z -404 .. -491   The citadel          Warfield, Bronze Gate, palace stair, Throne Court (the Hollow General)
 */
export const FALLEN_HOMELAND: LevelDef = {
  id: 'fallen-homeland', start: 'shelter', arena: COURT,
  gate: { x: 0, z: -435.7, width: 5.2, height: 7.3, openTime: 4.6 }, links: [],
  ...joinActs([{ structures: edges() }, SETTLEMENT, WOOD, ROAD, YARD, PASSAGE, SANCTUARY, CITADEL]),
};
