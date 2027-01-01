import { ash, broken, debris, deck, deckTop, fallen, fire, home, pillar, statue, wall, halfTurned, half, type Act } from '../build';
import { terrainHeight } from '../terrain';

const lookout = { x: 12.6, z: -149.6 }, top = deckTop(lookout.x, lookout.z), g = terrainHeight;
/** ACT II. The Forgotten Hunter: a path under old trees, the camp with its bow, a fight down the lane, and a gully whose bridge hangs by a rope. */
export const WOOD: Act = {
  structures: [
    { kind: 'tree', x: -8.6, z: -79.4, h: 10, r: 1 }, { kind: 'tree', x: 5.4, z: -84.6, h: 9, r: 0.85 }, { kind: 'tree', x: -13.4, z: -88.6, h: 11, r: 1.2 }, statue(3.8, -79.6, -0.5, 0.9, { lean: -0.1, sunk: 0.5, tone: 0.85 }), debris(2.9, -81.6, 1.2), ash(-4.4, -84.8, 2.9, 'reach'),
    // The camp, in a clearing under the biggest trees.
    { kind: 'tree', x: -18.8, z: -96, h: 14, r: 1.7, form: 'baobab' }, { kind: 'tree', x: 7.6, z: -94.4, h: 11, r: 1.2 }, { kind: 'tree', x: 6.8, z: -108.6, h: 10, r: 1 }, { kind: 'tree', x: -17.6, z: -109.8, h: 11, r: 1.1, form: 'bare' },
    { kind: 'tent', x: -11.6, z: -95.4, yaw: 0.9, s: 1.15 }, { kind: 'tent', x: -2, z: -93.4, yaw: -0.5, s: 1 }, { kind: 'tent', x: -13.6, z: -102.8, yaw: 1.5, s: 1.05 }, home(4.4, -101.4, -1.35, 1.3, { mirror: true, tone: 0.9, sunk: 0.1 }),
    { kind: 'fire', x: -6.4, z: -98.8, size: 0.85 }, { kind: 'rack', x: -8.6, z: -93.2, yaw: 0.2, w: 2.2, h: 1.9 }, { kind: 'pots', x: -9.8, z: -97.2, n: 5 }, { kind: 'pots', x: 1.6, z: -96.6, n: 4 }, { kind: 'spears', x: -3.6, z: -96, n: 3 },
    ash(-7.7, -99.9, 0.7, 'kneel'), // the hunter, still beside his bow
    // His practice ground: three gourds hung where he could see them from the fire.
    { kind: 'rack', x: -12.4, z: -109.4, yaw: 0.35, w: 2, h: 2.7 }, { kind: 'rack', x: -4.6, z: -112.6, yaw: 0, w: 2, h: 2.9 }, { kind: 'rack', x: 2.2, z: -110, yaw: -0.3, w: 2, h: 2.5 },
    { kind: 'palisade', x: -14, z: -114.8, yaw: -0.5, len: 6, h: 2 }, { kind: 'palisade', x: 7.6, z: -114.6, yaw: 0.6, len: 5, h: 2 },
    // The lane, and the gully.
    wall(-9.4, -119.6, 0.8, 1, { ...half, sunk: 0.4 }), pillar(-3.4, -122, 0.95, { variant: 'stump' }), pillar(9.8, -121.6, 1, { lean: 0.07 }), debris(-6.2, -121, 1.4), { kind: 'tree', x: 11.8, z: -117.4, h: 9, r: 0.9 }, { kind: 'cart', x: 7.4, z: -119.2, yaw: 0.9 },
    pillar(0.9, -137.4, 1.1), pillar(6.5, -137.4, 1.1), { kind: 'spears', x: -2.4, z: -139, n: 5 }, fire(9.4, -139.8), fallen(-3.6, -142.4, 0.6, 1.05), debris(11.6, -142.6, 1.5),
    { kind: 'arch', x: -14, z: -130, yaw: 1.5708, span: 6, pier: 1.4, h: 15, thick: 1.8, ruin: 0.35, y: -5 }, { kind: 'arch', x: 19, z: -130, yaw: 1.5708, span: 6, pier: 1.4, h: 14, thick: 1.8, ruin: 0.6, y: -5 },
    // The old lookout on the far side, and the way out of the trees.
    ...deck(lookout.x, lookout.z, 5.4, 7, ['s']), pillar(lookout.x + 1.9, lookout.z - 2.6, 0.75, { y: top - 0.05, variant: 'stump' }), { kind: 'banner', x: lookout.x - 1.9, z: lookout.z - 2.8, yaw: 0.2, h: 4.6, y: top },
    { kind: 'tree', x: -7.6, z: -147.4, h: 10.5, r: 1.1 }, { kind: 'tree', x: 16.8, z: -142.8, h: 9.5, r: 1 }, { kind: 'tree', x: -3.8, z: -156, h: 9, r: 0.9, form: 'bare' }, ...broken(-5, -152, 1.05, -2.6, -153.6, 1.1), wall(9.8, -157.6, -0.6, 1.1, halfTurned), { kind: 'corruption', x: -6.4, z: -143.6, r: 1.8 }, debris(1.6, -149.6, 1.2),
  ],
  checkpoints: [
    { id: 'wood', name: 'The Hunter\'s Wood', x: -1.4, z: -78, yaw: Math.PI },
    { id: 'camp', name: 'The hunting camp', x: -5, z: -96.6, yaw: Math.PI },
    { id: 'gully', name: 'The broken crossing', x: 1.6, z: -118.6, yaw: Math.PI },
  ],
  cover: [{ x: -7.4, z: -82.6, r: 1.6 }, { x: -2.4, z: -140.4, r: 1.6 }, { x: 0.8, z: -146.6, r: 1.8 }, { x: 6.8, z: -145, r: 1.6 }, { x: 5.6, z: -153.4, r: 1.7 }],
  interactables: [
    { id: 'bow', kind: 'pickup', gives: 'bow', x: -6.9, z: -101.2, yaw: 0.6, radius: 2, prompt: 'Take the Hunter\'s Bow', then: [{ type: 'say', lines: 'bow' }] },
    { id: 'arrows-camp', kind: 'supply', restocks: true, arrows: 12, heals: 1, x: -3.6, z: -101.6, radius: 2.2, prompt: 'Search the hunter\'s store', when: { taken: 'bow' } },
    { id: 'arrows-gully', kind: 'supply', restocks: true, arrows: 12, x: 6.2, z: -120.6, radius: 2, prompt: 'Take the arrows from the cart', when: { taken: 'bow' } },
    { id: 'lore-hunter', kind: 'lore', x: -11, z: -96.4, radius: 1.8, prompt: 'Read the hunter\'s tally', loreId: 'hunter' },
    { id: 'gourd-2', kind: 'supply', heals: 1, arrows: 4, x: lookout.x + 1.4, z: lookout.z - 1.6, y: top, radius: 1.8, prompt: 'Take the lookout\'s supplies' },
  ],
  targets: [
    { id: 'gourd-a', look: 'gourd', x: -12.4, y: g(-12.4, -109.4) + 1.9, z: -109.4, r: 0.42, when: { taken: 'bow' } },
    { id: 'gourd-b', look: 'gourd', x: -4.6, y: g(-4.6, -112.6) + 2.1, z: -112.6, r: 0.42, when: { taken: 'bow' } },
    { id: 'gourd-c', look: 'gourd', x: 2.2, y: g(2.2, -110) + 1.7, z: -110, r: 0.42, when: { taken: 'bow' } },
    { id: 'rope', look: 'rope', x: 3.7, y: 10.9, z: -137.2, r: 0.62 },
  ],
  barriers: [
    { id: 'lane', look: 'ash', x: 0.4, y: g(0.4, -117), z: -117, w: 32, h: 3, opens: { all: [{ shot: ['gourd-a', 'gourd-b', 'gourd-c'] }, { slain: ['wood-1', 'wood-2', 'wood-3'] }] } },
    { id: 'bridge', look: 'bridge', x: 3.7, y: 5.5, z: -129.8, w: 3.8, h: 0.5, d: 14.6, opens: { shot: ['rope'] } },
  ],
  spawns: [
    { id: 'wood-1', kind: 'straggler', x: -8, z: -115, yaw: 0.2, behaviour: 'kneel', waits: { shot: ['gourd-a', 'gourd-b', 'gourd-c'] }, tone: 0.85 },
    { id: 'wood-2', kind: 'straggler', x: 2.6, z: -115, yaw: -0.3, behaviour: 'kneel', waits: { shot: ['gourd-a', 'gourd-b', 'gourd-c'] }, size: 1.04 },
    { id: 'wood-3', kind: 'soldier', x: -2.8, z: -115.6, yaw: 0, behaviour: 'kneel', waits: { slain: ['wood-1', 'wood-2'], n: 1 } },
    { id: 'bank-1', kind: 'straggler', x: 0.4, z: -140.4, yaw: 0, behaviour: 'idle', size: 0.98 },
    { id: 'bank-2', kind: 'soldier', x: 7.2, z: -141, yaw: 0.1, behaviour: 'idle' },
    { id: 'look-1', kind: 'soldier', x: lookout.x - 0.6, z: lookout.z + 1.4, yaw: -0.5, behaviour: 'idle' },
  ],
  triggers: [
    { id: 't-wood', minX: -20, maxX: 20, minZ: -84, maxZ: -75, actions: [{ type: 'checkpoint', id: 'wood' }, { type: 'place', title: 'The Hunter\'s Wood', subtitle: 'The Ash does not like the old trees' }] },
    { id: 't-camp', minX: -24, maxX: 14, minZ: -98, maxZ: -91, actions: [{ type: 'checkpoint', id: 'camp' }, { type: 'say', lines: 'camp' }] },
    { id: 't-first-soldier', when: { slain: ['wood-1', 'wood-2'], n: 1 }, minX: -40, maxX: 40, minZ: -130, maxZ: -84, actions: [{ type: 'say', lines: 'firstSoldier' }, { type: 'hint', text: 'shield' }] },
    { id: 't-gully', minX: -20, maxX: 20, minZ: -123, maxZ: -117.5, actions: [{ type: 'checkpoint', id: 'gully' }, { type: 'say', lines: 'gully' }, { type: 'hint', text: 'rope' }] },
    { id: 't-lookout', minX: -20, maxX: 24, minZ: -146, maxZ: -137, actions: [{ type: 'hint', text: 'high' }] },
  ],
  objectives: [
    { id: 'camp', text: 'Locate the hunting camp', at: { x: -5.4, z: -96 }, done: { any: [{ past: -94 }, { taken: 'bow' }] } },
    { id: 'bow', text: 'Acquire the Hunter\'s Bow', at: { item: 'bow' }, done: { taken: 'bow' } },
    { id: 'gourds', text: 'Strike the hanging gourds', at: { targets: ['gourd-a', 'gourd-b', 'gourd-c'] }, done: { shot: ['gourd-a', 'gourd-b', 'gourd-c'] }, refill: 'arrows-camp', begin: [{ type: 'hint', text: 'bow' }] },
    { id: 'hold', text: 'Hold off the Ashbound in the wood', at: { who: ['wood-1', 'wood-2', 'wood-3'] }, done: { slain: ['wood-1', 'wood-2', 'wood-3'] }, begin: [{ type: 'say', lines: 'heard' }, { type: 'hint', text: 'bowFight' }] },
    { id: 'rope', text: 'Shoot the rope to lower the bridge', at: { targets: ['rope'] }, refill: 'arrows-gully', done: { shot: ['rope'] } },
    { id: 'out', text: 'Cross, and find the king\'s road', at: { x: 1.2, z: -163.5 }, done: { past: -161 }, then: [{ type: 'text', id: 'silent' }] },
  ],
};
