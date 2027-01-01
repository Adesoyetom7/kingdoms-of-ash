import { ash, broken, debris, deck, deckTop, fallen, fire, gate, half, halfTurned, pillar, statue, turned, wall, type Act } from '../build';
import { terrainHeight } from '../terrain';

const W = { x: -13.6, z: -186 }, E = { x: 9.4, z: -201 }, wTop = deckTop(W.x, W.z), eTop = deckTop(E.x, E.z), ALL = ['road-2', 'road-3', 'road-4', 'road-5', 'road-6', 'road-7'];
/** ACT III. The Silent Approach: a guarded road along the cliff. Over it on the left runs a raised walk, under the cliff edge a line of thickets; one guard stands apart with a blade worth having. */
export const ROAD: Act = {
  structures: [
    // The checkpoint the soldiers hold: two earthen towers and a broken wall across the way in.
    { kind: 'earthTower', x: -11.6, z: -170.4, yaw: 0.1, w: 4, h: 10, ruin: 0.12 }, { kind: 'earthTower', x: 9.6, z: -168.6, yaw: -0.2, w: 3.6, h: 7.5, ruin: 0.45 }, { kind: 'curve', x: -6.8, z: -164, r: 5.6, a: 2.3, b: 3.9, h: 2.6, thick: 1, ruin: 0.4 },
    { kind: 'palisade', x: 3.8, z: -171.4, yaw: 0.15, len: 5, h: 1.6 }, { kind: 'spears', x: -4, z: -172, n: 6 }, fire(-5.6, -174.6), { kind: 'banner', x: -7.6, z: -171.4, yaw: 0.25, h: 5 },
    // The raised walk.
    ...deck(W.x, W.z, 5, 16, ['s', 'n']), pillar(W.x + 1.8, W.z - 6.6, 0.8, { y: wTop - 0.05 }), pillar(W.x + 1.8, W.z + 6.4, 0.8, { y: wTop - 0.05, variant: 'stump' }), pillar(W.x + 1.8, W.z, 0.8, { y: wTop - 0.05, variant: 'stump' }), debris(W.x + 0.9, W.z + 3.4, 1.1), wall(W.x - 3.6, W.z - 3.6, Math.PI / 2, 1.1, { y: wTop - 0.1 }), wall(W.x - 3.6, W.z + 3.6, Math.PI / 2, 1.1, { ...halfTurned, y: wTop - 0.1 }),
    // The road between: toppled columns of the old procession, carts, whoever was on it.
    pillar(-6.2, -178, 1.1), ...broken(3.6, -179.4, 1.1, 1.2, -181.4, 1.9), pillar(-6.8, -195, 1.1, { lean: 0.05 }), ...broken(4.4, -193, 1.1, 6.6, -190.8, 0.5), { kind: 'cart', x: -1.8, z: -187.6, yaw: 1.1 }, debris(0.6, -184, 1.4), debris(-7.8, -203, 1.5),
    statue(-7.4, -183.4, 1.35, 1.05, { tone: 0.92 }), ash(1.4, -176.6, 3, 'reach'), ash(4.8, -184.8, 2.6, 'cower'),
    ...deck(E.x, E.z, 5, 8, ['s']), pillar(E.x - 1.8, E.z - 3, 0.8, { y: eTop - 0.05, variant: 'stump' }), { kind: 'banner', x: E.x + 1.9, z: E.z - 3.2, yaw: -0.3, h: 4.6, y: eTop },
    // Their fire.
    { kind: 'fire', x: 1.6, z: -211.6, size: 0.8 }, { kind: 'tent', x: 6.6, z: -213.6, yaw: -1.2, s: 1 }, { kind: 'pots', x: 4.2, z: -209.8, n: 4 }, { kind: 'palisade', x: -3, z: -207.4, yaw: -0.15, len: 5, h: 1.5 }, { kind: 'spears', x: -1.8, z: -213, n: 5 },
    // The alcove where the last guard keeps to himself, before one of the old kings.
    { kind: 'curve', x: -12.6, z: -223, r: 5.4, a: 2.9, b: 6.1, h: 3.6, thick: 1.1, ruin: 0.25 }, statue(-15.6, -224.4, 1.35, 1.25), fire(-13.6, -227), fallen(-10.4, -228.4, 0.7, 1),
    { kind: 'tree', x: -16.8, z: -206.6, h: 11, r: 1.3, form: 'baobab' }, { kind: 'tree', x: -15.2, z: -174.6, h: 8.5, r: 0.85 }, { kind: 'corruption', x: 10.6, z: -221.6, r: 1.9 }, debris(6, -225.4, 1.5), wall(-5.8, -217.6, 0.3, 0.8, { ...half, sunk: 0.3 }),
    // The War Gate.
    gate(0, -237.6, 1.45), wall(-11.4, -236.6, 0.2, 1.5, turned), wall(11.4, -236.8, -0.2, 1.5, halfTurned), pillar(9.7, -237.5, 1.15), { kind: 'earthTower', x: -17.4, z: -235.6, yaw: 0.2, w: 4.6, h: 12, ruin: 0.1 }, fire(-4.4, -232.6, 1.05), fire(4.4, -232.6, 1.05), { kind: 'spears', x: 6.4, z: -230.6, n: 6 },
  ],
  checkpoints: [
    { id: 'road', name: 'The King\'s Road', x: 0.6, z: -163, yaw: Math.PI },
    { id: 'wargate', name: 'The War Gate', stocked: true, x: 0, z: -231.6, yaw: Math.PI },
  ],
  cover: [{ x: 9.4, z: -174.4, r: 1.8 }, { x: 10.2, z: -182.6, r: 1.9 }, { x: 10.4, z: -191.6, r: 1.9 }, { x: 13.6, z: -208.4, r: 1.8 }, { x: 13.4, z: -216, r: 1.9 }, { x: -3.6, z: -199.6, r: 1.7 }, { x: -9.6, z: -210.6, r: 1.8 }, { x: -7.4, z: -214.4, r: 1.6 }, { x: -9.6, z: -177.6, r: 1.6 }, { x: 2, z: -219, r: 1.7 }],
  spawns: [
    { id: 'road-2', kind: 'soldier', x: -1.4, z: -176.4, yaw: 0, behaviour: 'patrol', patrol: [[-2, -176], [-3.4, -184.4], [1.4, -190], [1.8, -183]] },
    { id: 'road-3', kind: 'soldier', x: W.x + 0.4, z: W.z - 3.6, yaw: 1.5, behaviour: 'patrol', patrol: [[W.x + 0.2, W.z - 5], [W.x + 0.2, W.z + 4.6]], tone: 0.88 },
    { id: 'road-4', kind: 'soldier', x: E.x - 0.4, z: E.z - 1, yaw: -0.5, behaviour: 'idle', size: 1.03 },
    { id: 'road-5', kind: 'soldier', x: 2.6, z: -209.8, yaw: -2.6, behaviour: 'idle' },
    { id: 'road-6', kind: 'straggler', x: -0.2, z: -210.2, yaw: 2.4, behaviour: 'idle', size: 1.02 },
    { id: 'road-7', kind: 'soldier', name: 'The Lone Guard', x: -12.4, z: -222.8, yaw: -1.9, behaviour: 'idle', tone: 1.1 },
  ],
  interactables: [
    { id: 'blade', kind: 'pickup', gives: 'ashboundBlade', from: 'road-7', x: -12.4, z: -222.8, radius: 2, prompt: 'Take the Ashbound Blade', then: [{ type: 'say', lines: 'blade' }] },
    { id: 'arrows-walk', kind: 'supply', arrows: 6, x: W.x - 1.4, z: W.z - 1, y: wTop, radius: 1.8, prompt: 'Take the arrows' },
    { id: 'gourd-3', kind: 'supply', heals: 1, arrows: 4, x: 6.4, z: -211, radius: 1.8, prompt: 'Take the camp\'s supplies' },
  ],
  barriers: [{ id: 'wargate', look: 'thorns', x: 0, y: terrainHeight(0, -237.3), z: -237.3, w: 4.9, h: 4.6, opens: { all: [{ taken: 'blade' }, { near: { x: 0, z: -235, r: 4 } }] } }],
  triggers: [
    { id: 't-road', minX: -20, maxX: 20, minZ: -167, maxZ: -161.5, actions: [{ type: 'checkpoint', id: 'road' }, { type: 'place', title: 'The King\'s Road', subtitle: 'Held by what is left of his army' }, { type: 'say', lines: 'road' }, { type: 'hint', text: 'stone' }] },
    { id: 't-choice', minX: -20, maxX: 20, minZ: -178, maxZ: -171, actions: [{ type: 'hint', text: 'ways' }] },
    { id: 't-alone', minX: -20, maxX: 0, minZ: -220, maxZ: -212, when: { not: { slain: ['road-7'] } }, actions: [{ type: 'say', lines: 'lone' }] },
    { id: 't-wargate', minX: -20, maxX: 20, minZ: -235, maxZ: -228.5, when: { taken: 'blade' }, actions: [{ type: 'checkpoint', id: 'wargate' }] },
  ],
  objectives: [
    { id: 'guards', text: 'Defeat or bypass the guards', at: { x: -8.4, z: -215 }, done: { any: [{ past: -214 }, { slain: ALL }] } },
    { id: 'lone', text: 'Bring down the lone guard', at: { who: ['road-7'] }, done: { slain: ['road-7'] } },
    { id: 'blade', text: 'Acquire the Ashbound Blade', at: { item: 'blade' }, done: { taken: 'blade' }, then: [{ type: 'hint', text: 'fight' }] },
    { id: 'wargate', text: 'Cut through the War Gate', at: { x: 0, z: -236, up: 2.6 }, done: { open: 'wargate' }, then: [{ type: 'text', id: 'commander' }] },
  ],
};
