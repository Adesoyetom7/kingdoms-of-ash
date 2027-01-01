import { ash, at, broken, debris, deck, deckTop, fallen, fire, gate, half, halfTurned, pillar, put, statue, turned, wall, type Act } from '../build';
import { terrainHeight } from '../terrain';

const L = { x: -14.6, z: -357 }, R = { x: 14.6, z: -360 }, lTop = deckTop(L.x, L.z), rTop = deckTop(R.x, R.z);
/** The dais of the shrine: its top, and where its stair and altar stand. */
const D = { x: 0, z: -394.6, w: 11, d: 7, top: deckTop(0, -389) }, y = D.top;
const DEFENDERS = ['court-1', 'court-2', 'court-3', 'court-4', 'hall-1', 'hall-2'], RISEN = ['risen-1', 'risen-2', 'risen-3'];
const v = (x: number, up: number, z: number) => ({ x, y: y + up, z });
/** ACT V. The Ancestral Sanctuary: outer gate, forecourt watched from two walks, the hall of statues, and the Oathkeeper. */
export const SANCTUARY: Act = {
  structures: [
    gate(0, -336.6, 1.5), wall(-11.8, -336.2, 0.12, 1.5, turned), wall(11.8, -336.4, -0.12, 1.5), fire(-4.8, -332.6, 1.1), fire(4.8, -332.6, 1.1), { kind: 'banner', x: -7.4, z: -333.6, yaw: 0.1, h: 5.6 }, { kind: 'banner', x: 7.4, z: -333.6, yaw: -0.1, h: 5.6 },
    // Forecourt.
    { kind: 'curve', x: -12, z: -350, r: 10.5, a: 3.9, b: 5.5, h: 4.6, thick: 1.5, ruin: 0.15 }, { kind: 'curve', x: 12, z: -350, r: 10.5, a: 0.8, b: 2.4, h: 4.6, thick: 1.5, ruin: 0.3 },
    ...deck(L.x, L.z, 5.4, 11, ['s', 'n']), pillar(L.x + 2, L.z + 4.4, 0.85, { y: lTop - 0.05 }), pillar(L.x + 2, L.z - 4.4, 0.85, { y: lTop - 0.05 }), pillar(L.x + 2, L.z, 0.85, { y: lTop - 0.05, variant: 'stump' }),
    ...deck(R.x, R.z, 5.4, 11, ['s', 'n']), pillar(R.x - 2, R.z + 4.4, 0.85, { y: rTop - 0.05, variant: 'stump' }), pillar(R.x - 2, R.z - 4.4, 0.85, { y: rTop - 0.05 }),
    statue(-5.4, -346.4, 0.2, 1.25), statue(5.4, -346.4, -0.2, 1.25), ...broken(-6.2, -355, 1.15, -3.8, -353.8, 1.2), pillar(6.2, -355, 1.15), pillar(-6.2, -364, 1.15), pillar(6.2, -364, 1.15, { lean: 0.04 }), fire(-2.8, -350.6), fire(7.6, -358.6), fire(-8.2, -360.4), { kind: 'pots', x: 9.4, z: -352, n: 5 }, debris(2.6, -358, 1.4), debris(-9.4, -349.4, 1.5), fallen(8.6, -366.4, -0.5, 1.05), { kind: 'corruption', x: -11, z: -368.4, r: 1.7 },
    // The hall of the first kings: a double row of statues down to the stair.
    wall(-15.6, -374, 0.5, 1.4, half), wall(15.6, -374, -0.5, 1.4, halfTurned), ...[-373, -379, -385].flatMap((z, i) => [statue(-7, z, Math.PI / 2, 1.35, { tone: 0.94 + i * 0.03 }), statue(7, z, -Math.PI / 2, 1.35, i === 1 ? { lean: 0.07, sunk: 0.2 } : {})]), ...[-376, -382].flatMap((z) => [fire(-6.6, z, 1), fire(6.6, z, 1)]),
    { kind: 'tree', x: -14.6, z: -384.8, h: 13, r: 1.5, form: 'baobab' }, { kind: 'tree', x: 15.2, z: -386, h: 12.5, r: 1.4, form: 'baobab' }, ash(-3.6, -387, 3.05, 'kneel'), ash(6.7, -386.4, 3.2, 'kneel'), ash(-5.6, -388.4, 2.9, 'kneel'), { kind: 'pots', x: 5.8, z: -388.4, n: 5 },
    // The dais.
    ...deck(D.x, D.z, D.w, D.d, [], y), ...[-3.9, 0, 3.9].map((x) => put('royalStaircase', x, D.z + D.d / 2 + 1.72, 0, 1.36, { y: y - 2.02, mirror: x > 0 })), put('ancestralShrine', 0, -395.4, 0, 1.25, { y: y - 0.02 }), gate(0, -397.6, 0.9, { y: y - 0.05 }),
    pillar(-4.6, -391.9, 0.9, { y: y - 0.05 }), pillar(4.6, -391.9, 0.9, { y: y - 0.05 }), fire(-3, -392.2, 0.85, { y: y - 0.02 }), fire(3, -392.2, 0.85, { y: y - 0.02 }), statue(-8.4, -391, 0.12, 1.15), statue(8.4, -391, -0.12, 1.15), fallen(-11, -392.6, 0.5, 1.05), debris(10.8, -393.2, 1.5),
    // The way on, past the dais on either side, and the growth that closes it.
    wall(-12.4, -401.6, 0.25, 1.4, turned), wall(12.4, -401.6, -0.25, 1.4), pillar(-5.2, -402.4, 1.2), pillar(5.2, -402.4, 1.2),
  ],
  checkpoints: [{ id: 'forecourt', name: 'The sanctuary gate', x: 0, z: -333, yaw: Math.PI }, { id: 'hall', name: 'The Hall of First Kings', x: 0, z: -369, yaw: Math.PI }, { id: 'shrine', stocked: true, name: 'The Ancestral Sanctuary', x: 0, z: -386, yaw: Math.PI }],
  cover: [{ x: -9.8, z: -344.6, r: 1.7 }, { x: 10.4, z: -345.4, r: 1.7 }, { x: -2.6, z: -360.4, r: 1.6 }, { x: 10.2, z: -370.6, r: 1.7 }, { x: -10.6, z: -378, r: 1.7 }, { x: 11, z: -380, r: 1.7 }],
  spawns: [
    { id: 'court-1', kind: 'soldier', x: L.x + 0.6, z: L.z + 1.6, yaw: 1.2, behaviour: 'idle', tone: 0.9 },
    { id: 'court-2', kind: 'soldier', x: R.x - 0.6, z: R.z + 2, yaw: -1.1, behaviour: 'idle', size: 1.02 },
    { id: 'court-3', kind: 'soldier', x: -2.6, z: -356.6, yaw: 0, behaviour: 'patrol', patrol: [[-2.6, -351.6], [3.4, -352.6], [3, -363], [-3, -363.4]] },
    { id: 'court-4', kind: 'straggler', x: 2.8, z: -366.2, yaw: 0.2, behaviour: 'idle', hp: 100, size: 1.06, tone: 0.75 },
    { id: 'hall-1', kind: 'soldier', x: -2.8, z: -379.4, yaw: 0.3, behaviour: 'idle' },
    { id: 'hall-2', kind: 'soldier', name: 'Warden of the Dead Kings', x: 2.8, z: -381.4, yaw: -0.2, behaviour: 'idle', hp: 170, size: 1.08, tone: 0.72 },
    { id: 'risen-1', kind: 'soldier', x: -4, z: -381, yaw: Math.PI, behaviour: 'kneel', waits: { taken: 'blessing' }, tone: 0.8 },
    { id: 'risen-2', kind: 'straggler', x: 4.4, z: -380, yaw: Math.PI, behaviour: 'kneel', waits: { taken: 'blessing' } },
    { id: 'risen-3', kind: 'soldier', x: 0.4, z: -376, yaw: Math.PI, behaviour: 'kneel', waits: { slain: RISEN, n: 1 }, size: 1.04 },
  ],
  interactables: [
    { id: 'oathkeeper', kind: 'altar', gives: 'oathkeeper', x: 0, z: -393.5, y, yaw: 0, radius: 2.2, prompt: 'Take up the Oathkeeper', when: { slain: DEFENDERS, n: 5 }, then: [{ type: 'checkpoint', id: 'shrine' }, { type: 'cutscene', id: 'oathkeeper' }] },
    { id: 'shrine', kind: 'shrine', x: 0, z: -393.7, y, radius: 2.3, blesses: 'blessing', prompt: 'Kneel before the ancestors', when: { taken: 'oathkeeper' } },
    { id: 'gourd-6', kind: 'supply', heals: 1, arrows: 6, x: R.x + 1.4, z: R.z - 1.5, y: rTop, radius: 1.8, prompt: 'Take the sentry\'s supplies' },
    { id: 'lore-kings', kind: 'lore', x: -5.2, z: -373.2, radius: 1.8, prompt: 'Read the king\'s name', loreId: 'kings' },
  ],
  barriers: [{ id: 'ward', look: 'thorns', x: 0, y: terrainHeight(0, -403.4), z: -403.4, w: 19, h: 3.6, opens: { all: [{ taken: 'blessing' }, { slain: RISEN }] } }],
  triggers: [
    { id: 't-forecourt', minX: -14, maxX: 14, minZ: -335.6, maxZ: -331, when: { any: [{ slain: ['brute'] }, { past: -334.5 }] }, actions: [{ type: 'checkpoint', id: 'forecourt' }, { type: 'place', title: 'The Ancestral Sanctuary', subtitle: 'Where the first oath was sworn' }, { type: 'say', lines: 'shrineNear' }] },
    { id: 't-hall', minX: -21, maxX: 21, minZ: -372, maxZ: -367, when: { slain: ['court-1', 'court-2', 'court-3', 'court-4'], n: 3 }, actions: [{ type: 'checkpoint', id: 'hall' }] },
  ],
  objectives: [
    { id: 'enter', text: 'Enter the sanctuary', at: { x: 0, z: -343.5 }, done: { past: -341 } },
    { id: 'secure', text: 'Secure the sanctuary', at: { who: DEFENDERS }, done: { slain: DEFENDERS, n: 5 }, then: [{ type: 'say', lines: 'secured' }] },
    { id: 'oathkeeper', text: 'Reclaim the Oathkeeper', at: { item: 'oathkeeper' }, done: { taken: 'oathkeeper' } },
    { id: 'kneel', text: 'Kneel before the ancestral shrine', at: { item: 'shrine' }, done: { taken: 'blessing' } },
    { id: 'risen', text: 'Free the fallen guard with the Oathkeeper', at: { who: RISEN }, done: { slain: RISEN }, begin: [{ type: 'hint', text: 'wrath' }], then: [{ type: 'say', lines: 'freed' }] },
  ],
  cutscenes: [{
    id: 'oathkeeper', leave: { x: 0, z: -392.6, yaw: 0 },
    shots: [
      { even: true, fov: 36, duration: 4.8, from: v(-1.6, 0.6, -392), to: v(-1.3, 0.9, -391.7), look: v(0, 1, -393.2), lookTo: v(0, 1.4, -393.1) },
      { even: true, fov: 44, duration: 4.6, from: v(0, 0.4, -389.6), to: v(0, 0.8, -388.4), look: v(0, 1.6, -393.6), lookTo: v(0, 2.4, -394.6) },
    ],
    acts: [{ at: 0, x: 0, z: -393, yaw: 0, clip: 'claim', rate: 0.5 }, { at: 4.8, x: 0, z: -392.6, yaw: 0 }],
    cues: [{ at: 0.3, type: 'say', lines: 'oathkeeper' }, { at: 0.4, type: 'place', title: 'The Oathkeeper', subtitle: 'The sword of his fathers, kept for him' }],
  }, {
    // He kneels, the dead kings speak, and on the last line he rises with the gold awake in the sword. Then the camera turns to the hall, where the guard is getting up.
    id: 'blessing', leave: { x: 0, z: -392.6, yaw: 0 },
    shots: [
      { even: true, fov: 40, duration: 4.6, from: v(2.2, 1.25, -390.4), to: v(1.6, 1.35, -390.2), look: v(0, 0.9, -393.2), lookTo: v(0, 1.1, -393.4) },
      { even: true, fov: 34, duration: 4.4, from: v(-1.5, 0.95, -393.3), to: v(-1.25, 1.0, -393.4), look: v(0, 0.75, -392.3), lookTo: v(0, 0.85, -392.3) },
      { even: true, fov: 44, duration: 5.2, from: v(0, 0.5, -389.4), to: v(0, 0.9, -388.2), look: v(0, 1.3, -393.4), lookTo: v(0, 2.2, -394.4) },
      { even: true, fov: 46, duration: 2.6, from: v(1.6, 2.1, -395.4), to: v(1.2, 2, -395), look: at(0, -378, 1) },
    ],
    acts: [{ at: 0, x: 0, z: -392.1, yaw: Math.PI, clip: 'kneel', rate: 0.6 }, { at: 9, x: 0, z: -393, yaw: 0, clip: 'kneel', rate: 9 }, { at: 9.2, clip: 'rise', rate: 0.75 }, { at: 10.7, clip: 'shout', rate: 0.72 }, { at: 14.1, who: 'risen-1', rise: true }, { at: 14.2, x: 0, z: -392.6, yaw: 0 }, { at: 14.5, who: 'risen-2', rise: true }],
    cues: [{ at: 0.9, type: 'say', lines: 'blessing' }, { at: 4.6, type: 'glow' }, { at: 11.6, type: 'surge' }],
    then: [{ type: 'place', title: 'Oathkeeper Awakened', subtitle: 'Ancestral Wrath Unlocked' }],
  }],
};
