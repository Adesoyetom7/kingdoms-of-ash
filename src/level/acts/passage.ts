import { ash, broken, debris, fallen, fire, half, halfTurned, pillar, put, statue, turned, wall, type Act } from '../build';

/** The Royal Passage: the last whole bridge of the kingdom, and what waits on the far side of it. */
export const PASSAGE: Act = {
  structures: [
    // The bridge (top 5.2), on its piers, between the arches of the older one. The official stair climbs off its far end.
    { kind: 'block', x: 0, y: 4.6, z: -291.6, w: 5.2, h: 1.2, d: 24, yaw: 0 }, ...[-284.6, -291.6, -298.6].map((z) => ({ kind: 'block' as const, x: 0, y: -7, z, w: 3.4, h: 22, d: 2.6, yaw: 0 })), put('royalStaircase', 0, -303, 0, 1.36, { y: 5.18 }), put('royalStaircase', -3.2, -303, 0, 1.36, { y: 5.18, mirror: true, tone: 0.95 }), put('royalStaircase', 3.2, -303, 0, 1.36, { y: 5.18, tone: 0.95 }),
    { kind: 'bound', x: -2.5, z: -291.4, yaw: Math.PI / 2, len: 23, h: 9 }, { kind: 'bound', x: 2.5, z: -291.4, yaw: Math.PI / 2, len: 23, h: 9 },
    ...[-284, -290, -296].flatMap((z) => [pillar(-2.3, z, 0.42, { y: 5.15 }), pillar(2.3, z, 0.42, { y: 5.15, variant: z === -290 ? 'stump' as const : 'whole' as const })]),
    { kind: 'arch', x: -11, z: -286, yaw: 1.5708, span: 5.2, pier: 1.3, h: 24, thick: 1.7, ruin: 0.06, y: -15.5 }, { kind: 'arch', x: -11, z: -294, yaw: 1.5708, span: 5.2, pier: 1.3, h: 24, thick: 1.7, ruin: 0.35, y: -15.5 }, { kind: 'arch', x: -11, z: -302, yaw: 1.5708, span: 5.2, pier: 1.3, h: 23, thick: 1.7, ruin: 0.12, y: -15.5 },
    { kind: 'arch', x: 13, z: -286, yaw: 1.5708, span: 5.2, pier: 1.3, h: 22, thick: 1.7, ruin: 0.4, y: -15.5 }, { kind: 'arch', x: 13, z: -302, yaw: 1.5708, span: 5.2, pier: 1.3, h: 23, thick: 1.7, ruin: 0.2, y: -15.5 },
    fire(-4.6, -279.2, 1.05), fire(4.6, -279.2, 1.05), statue(-6.6, -307.6, 0.4, 1.3), statue(6.6, -307.6, -0.4, 1.3, { sunk: 0.3, lean: -0.08 }),
    // Where the king's guard drilled. Something heavy has been using it since.
    wall(-14.8, -314, Math.PI / 2, 1.35, turned), wall(-15, -323, Math.PI / 2 + 0.06, 1.4, { ...half, tone: 0.92 }), wall(14.8, -315, -Math.PI / 2, 1.35), wall(15, -324, -Math.PI / 2 - 0.08, 1.35, { ...halfTurned, sunk: 0.2 }),
    ...broken(-7.6, -314.6, 1.2, -5.4, -312.8, 2.1), pillar(8, -314, 1.2), pillar(-8, -326, 1.2, { lean: -0.05 }), ...broken(7.8, -325.6, 1.2, 10.4, -323.8, 0.9), debris(-10.6, -319, 1.8), debris(3.4, -311.4, 1.5), debris(11, -318.6, 1.6), debris(-3.2, -327.4, 1.3),
    { kind: 'corruption', x: -11.4, z: -326.6, r: 1.9 }, { kind: 'cart', x: 10.8, z: -311.8, yaw: 0.7 }, { kind: 'spears', x: -9.6, z: -310.6, n: 7 }, fallen(4.6, -328.4, -0.4, 1.1), fire(-6.4, -321, 1), fire(7.2, -319.6, 1), ash(1.8, -313.6, 2.8, 'cower'), ash(-1.6, -309.4, 3.1, 'reach'),
  ],
  checkpoints: [{ id: 'passage', name: 'The Royal Passage', x: 0, z: -277.6, yaw: Math.PI }, { id: 'drill', name: 'The drill yard', x: 0, z: -307, yaw: Math.PI }],
  spawns: [
    { id: 'brute', kind: 'brute', x: 0, z: -322.6, yaw: 0, behaviour: 'idle', leash: 40 },
    { id: 'pass-1', kind: 'soldier', x: -5.2, z: -317, yaw: 0.5, behaviour: 'idle' },
  ],
  interactables: [{ id: 'gourd-5', kind: 'supply', heals: 1, arrows: 6, x: 9, z: -312.4, radius: 2, prompt: 'Search the cart' }],
  cover: [{ x: -11, z: -313.4, r: 1.8 }, { x: 11.2, z: -321.4, r: 1.7 }],
  triggers: [
    { id: 't-passage', minX: -12, maxX: 12, minZ: -280, maxZ: -275.5, actions: [{ type: 'checkpoint', id: 'passage' }, { type: 'place', title: 'The Royal Passage', subtitle: 'Forty years in the building' }, { type: 'say', lines: 'causeway' }] },
    { id: 't-drill', minX: -16, maxX: 16, minZ: -310, maxZ: -305, actions: [{ type: 'checkpoint', id: 'drill' }, { type: 'say', lines: 'bruteNear' }, { type: 'hint', text: 'brute' }] },
  ],
  objectives: [
    { id: 'reach', text: 'Reach the ancestral sanctuary', at: { x: 0, z: -312 }, done: { past: -310 } },
    { id: 'brute', text: 'Bring down the Corrupted Brute, or get past it', at: { who: ['brute'] }, done: { any: [{ slain: ['brute'] }, { past: -338 }] } },
  ],
};
