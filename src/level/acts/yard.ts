import { ash, at, broken, debris, fallen, fire, half, halfTurned, pillar, statue, turned, wall, type Act } from '../build';
import type { Structure } from '../types';

const C = { x: 0, z: -258, r: 14 };
/** The commander's yard is round, as the first builders made them: drystone in a great curve, broken on the cliff side. */
const ring = (): Structure[] => [
  { kind: 'curve', x: C.x, z: C.z, r: 17.6, a: 0.62, b: 2.6, h: 5.6, thick: 1.7, ruin: 0.3 }, { kind: 'curve', x: C.x, z: C.z, r: 17.6, a: 3.7, b: 5.66, h: 6.2, thick: 1.7, ruin: 0.12 },
  ...[0.5, 1.15, 2.0, 2.64, 3.64, 4.3, 5.1, 5.78].map((a, i): Structure => pillar(C.x + Math.sin(a) * 14.6, C.z + Math.cos(a) * 14.6, 1.15, { variant: i === 1 || i === 6 ? 'stump' : 'whole', lean: i === 3 ? 0.05 : 0 })),
  { kind: 'earthTower', x: 15.8, z: -247.4, yaw: 0.5, w: 4.4, h: 11, ruin: 0.3 }, { kind: 'earthTower', x: -16, z: -269, yaw: 0.4, w: 5, h: 13, ruin: 0.08 },
];
/** ACT IV. The Ashbound Commander. */
export const YARD: Act = {
  structures: [
    ...ring(), wall(-9.8, -243.2, 0.35, 1.3, turned), wall(9.8, -243.2, -0.35, 1.3, half), ...broken(6.6, -246.4, 1, 8.8, -247.6, 1.4),
    { kind: 'tent', x: -11.2, z: -262.6, yaw: 1.3, s: 1.5 }, { kind: 'palisade', x: 11.8, z: -262, yaw: -1.2, len: 5, h: 2.2 }, { kind: 'spears', x: 10.2, z: -266, n: 8 }, { kind: 'spears', x: -9.6, z: -249.4, n: 6 },
    { kind: 'banner', x: -5.2, z: -270.4, yaw: 0.15, h: 6 }, { kind: 'banner', x: 5.2, z: -270.4, yaw: -0.15, h: 6 }, fallen(10.4, -252.4, -0.9, 1.1), statue(-6.8, -272.4, 0.2, 1.3), statue(6.8, -272.4, -0.2, 1.3, { lean: 0.06 }),
    fire(-8.6, -267.6, 1.15), fire(8.6, -267.6, 1.15), fire(-9.8, -253, 1.05), fire(10, -256.4, 1.05), { kind: 'corruption', x: 11.4, z: -258.6, r: 1.6 }, debris(-11.6, -256.6, 1.4), debris(5.8, -271, 1.3), ash(-3.6, -269.6, 0.3, 'shield'), ash(3.4, -269.8, -0.3, 'shield'),
    wall(-9.6, -275, 0.1, 1.3, halfTurned), wall(9.6, -275, -0.1, 1.3),
  ],
  arenas: [{ id: 'yard', x: C.x, z: C.z, r: C.r, boss: 'commander', seals: [{ x: 0, z: -242, half: 12 }, { x: 0, z: -274, half: 8 }] }],
  spawns: [
    { id: 'commander', kind: 'commander', x: 0, z: -263, yaw: 0, behaviour: 'kneel' },
    { id: 'guard-1', kind: 'soldier', x: -8.4, z: -260.6, yaw: 1, behaviour: 'kneel', waits: { hurt: 'commander', below: 0.5 }, beside: 'commander', hp: 84 },
    { id: 'guard-2', kind: 'soldier', x: 8, z: -261.4, yaw: -1, behaviour: 'kneel', waits: { hurt: 'commander', below: 0.5 }, beside: 'commander', hp: 84 },
  ],
  triggers: [
    { id: 't-yard', minX: -20, maxX: 20, minZ: -254, maxZ: -247.5, when: { not: { slain: ['commander'] } }, actions: [{ type: 'cutscene', id: 'commander-intro' }, { type: 'hint', text: 'commander' }] },
  ],
  interactables: [{ id: 'gourd-4', kind: 'supply', heals: 2, arrows: 8, x: -10.4, z: -261, radius: 2.2, prompt: 'Take the Commander\'s stores', when: { slain: ['commander'] } }],
  objectives: [
    { id: 'commander', text: 'Defeat the Ashbound Commander', at: { who: ['commander'] }, done: { slain: ['commander'] }, then: [{ type: 'cutscene', id: 'commander-falls' }] },
  ],
  cutscenes: [
    { id: 'commander-intro', wakes: 'commander', lines: 'commanderIntro', nameCard: 'commander', acts: [{ at: 0, x: 0, z: -250.5, yaw: Math.PI }, { at: 2.6, who: 'commander', rise: true }], shots: [
      { even: true, fov: 38, duration: 2.6, from: at(2.6, -259.4, 0.7), to: at(2.1, -260, 0.9), look: at(0, -263, 0.9) },
      { even: true, fov: 42, duration: 2.5, from: at(-1.6, -259.8, 1.1), to: at(-1.3, -259.4, 1.3), look: at(0, -263, 1.2), lookTo: at(0, -263, 1.7) },
      { even: true, fov: 46, duration: 2.6, from: at(1.5, -248, 2), to: at(1.3, -248.4, 1.9), look: at(0, -263, 1.3) },
    ] },
    { id: 'commander-falls', lines: 'commanderFalls', shots: [{ even: true, fov: 44, duration: 3.6, from: at(0, -262, 2), to: at(0, -264, 2.4), look: at(0, -280, 3.4) }], then: [{ type: 'text', id: 'sanctuary' }] },
  ],
};
