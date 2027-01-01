import { ash, broken, debris, fallen, fire, gate, half, halfTurned, home, pillar, statue, turned, wall, type Act } from '../build';
import { terrainHeight } from '../terrain';

/** ACT I. Awakening: a house with no roof, the outer field, the dead village, and an ambush in its market. Nothing but his hands. */
export const SETTLEMENT: Act = {
  structures: [
    // The shelter. Ade wakes in what is left of a house, with more of the settlement sinking into the bank around it.
    home(-1.5, 13.6, Math.PI, 1.35), home(7.6, 9.2, Math.PI + 0.9, 1.2, { mirror: true, sunk: 0.35, tone: 0.9 }), home(-10.4, 8.4, 1.9, 1.15, { sunk: 0.8, tone: 0.86 }),
    { kind: 'curve', x: 0, z: 9, r: 11, a: -1.25, b: 1.25, h: 2.9, thick: 1.1, ruin: 0.35 }, { kind: 'block', x: 0, y: 1, z: 21, w: 8, h: 3.4, d: 1.4, yaw: 0 }, { kind: 'granary', x: -6.6, z: 3.4, yaw: 0.6, h: 2.5 },
    debris(1.9, 15.4, 1.3), debris(3.6, 12.8, 1.1), debris(-5.9, 10.9, 1.5), { kind: 'pots', x: 1.9, z: 10.6, n: 4 }, { kind: 'cart', x: 4.6, z: 5.2, yaw: 2.4 }, { kind: 'fire', x: -4.5, z: 7.6, size: 0.6 },
    // The Fallen Gate: the first thing Ade sees, and the way into the village.
    gate(4.6, -29.4, 1.25, { yaw: 0.05 }), { kind: 'curve', x: -6.5, z: -24.6, r: 6.4, a: 2.1, b: 3.9, h: 4, thick: 1.5, ruin: 0.3 }, { kind: 'curve', x: 15.6, z: -24.6, r: 6.2, a: 2.5, b: 4.2, h: 3.6, thick: 1.5, ruin: 0.5 }, debris(12.4, -28.2, 1.7), debris(-3, -27.6, 1.4),
    pillar(-1.4, -18.2, 1.35, { yaw: 0.2 }), ...broken(10.6, -18.6, 1.35, 12.6, -16.4, 0.7), fire(0.7, -26, 1), fire(8.7, -25.8, 1, { cold: true }),
    { kind: 'palisade', x: -10.2, z: -8.4, yaw: 1.35, len: 7, h: 1.7 }, { kind: 'palisade', x: -11.8, z: 0.4, yaw: 1.62, len: 6, h: 1.5 }, wall(-9.4, -22.4, 1.2, 0.95, { ...halfTurned, sunk: 0.35 }),
    statue(-5.6, -3.4, 0.75, 0.95, { lean: 0.13, sunk: 0.45, tone: 0.9 }), { kind: 'tree', x: -9.4, z: -14.6, h: 8, r: 0.8 },
    { kind: 'spears', x: -0.9, z: -11.6, n: 4 }, { kind: 'spears', x: 7.4, z: -22.5, n: 5 }, fallen(8.9, -12.2, -0.8, 1), fallen(-3.6, -20.6, 0.5, 0.95),
    ash(6.2, -3.6, 2.9, 'cower'), ash(5.3, -5, 3.3, 'reach'), ash(-0.2, -16.8, 0.2, 'reach'), { kind: 'banner', x: 9.3, z: -19.8, yaw: -0.15, h: 4.6 }, debris(-1, -21.4, 1.2), debris(8, -9, 1.3),
    // The village: empty houses on both sides of the road, stores that hold nothing, low cover between them.
    home(-7.4, -36.4, 1.15, 1.35), home(17, -38.2, -1.45, 1.4, { mirror: true, tone: 0.92 }), home(-10, -48.2, 1.6, 1.4, { mirror: true, tone: 0.95 }), home(18.2, -50, -1.75, 1.3, { tone: 0.88, sunk: 0.1 }), home(-12.6, -60.4, 1.8, 1.35, { tone: 0.93 }),
    { kind: 'granary', x: -12.6, z: -41.8, yaw: 0.4, h: 2.9 }, { kind: 'granary', x: 20.4, z: -44.2, yaw: 2, h: 2.6 }, { kind: 'granary', x: 13.8, z: -36, yaw: 1, h: 2.3, fallen: true }, { kind: 'earthTower', x: 21, z: -58.4, yaw: -0.2, w: 4.2, h: 9.5, ruin: 0.3 },
    { kind: 'curve', x: 13.6, z: -43.6, r: 2.9, a: 1.9, b: 4.4, h: 1.5, thick: 0.6, ruin: 0.45 }, { kind: 'curve', x: -4.2, z: -53.4, r: 2.6, a: -1.1, b: 1.3, h: 1.35, thick: 0.6, ruin: 0.4 }, wall(17.8, -58, -1.5, 1.15, turned), ...broken(-7.8, -54.4, 1.05, -6, -56.2, 1.2), wall(10.8, -56.2, 0.1, 0.75, { ...half, sunk: 0.3 }),
    { kind: 'tree', x: -4.6, z: -46.2, h: 11, r: 1.15, form: 'baobab' }, ash(-2.2, -44.6, -2, 'kneel'), ash(-3.2, -48.4, -0.5, 'kneel'), ash(-2, -47.4, -1.1, 'cower'), ash(15, -52.9, 2, 'shield'), ash(14.3, -53.5, 2, 'cower'),
    { kind: 'cart', x: 11.2, z: -35, yaw: -0.5 }, { kind: 'pots', x: -3.8, z: -39.6, n: 5 }, { kind: 'pots', x: 14, z: -47.2, n: 6 }, debris(13.4, -40.4, 1.6), debris(-4.6, -42.2, 1.2), debris(9.6, -48.6, 1.1), { kind: 'fire', x: 8.6, z: -51.4, size: 0.7 },
    // The market. Some of those kneeling between the stalls are not dead.
    { kind: 'stall', x: -6.6, z: -62.4, yaw: 1.65, w: 3.6 }, { kind: 'stall', x: 12.8, z: -61, yaw: -1.5, w: 3.6 }, { kind: 'stall', x: 11.6, z: -66, yaw: -1.2, w: 3.4 },
    { kind: 'drape', x: 3.2, z: -58.6, yaw: 0.08, len: 15.5, h: 5 }, { kind: 'drape', x: 2.4, z: -66.6, yaw: 0.05, len: 14, h: 4.8 },
    ash(-3.6, -66.4, 1.2, 'stand'), ash(8.8, -58.4, 0.4, 'kneel'), ash(-2.6, -60.6, 0.2, 'kneel'), ash(8.4, -68.6, 0.9, 'kneel'), { kind: 'pots', x: 10.2, z: -59.2, n: 6 }, { kind: 'pots', x: -4.4, z: -60, n: 5 }, { kind: 'spears', x: -5.4, z: -66.8, n: 4 },
    fire(9, -63.6), fire(-4, -57.8, 0.95, { cold: true }), { kind: 'corruption', x: 12.6, z: -55.4, r: 2 }, { kind: 'corruption', x: -8.6, z: -66.8, r: 1.9 }, debris(15.4, -63, 1.7), debris(-1.2, -60.6, 1.1),
    { kind: 'banner', x: -8.4, z: -70.6, yaw: 0.3, h: 5 }, { kind: 'palisade', x: 9.2, z: -72.6, yaw: 0.25, len: 5, h: 2.4 }, { kind: 'palisade', x: -7.8, z: -73, yaw: -0.3, len: 5, h: 2.4 },
  ],
  checkpoints: [
    { id: 'shelter', name: 'The shelter', x: -1.8, z: 8.4, yaw: Math.PI },
    { id: 'village', name: 'The Ashen Village', x: 4.6, z: -33.6, yaw: Math.PI },
    { id: 'market', name: 'The Royal Market', x: 4.2, z: -53.4, yaw: Math.PI },
  ],
  cover: [{ x: 0.2, z: -8.2, r: 1.7 }, { x: 6.6, z: -16.4, r: 1.6 }, { x: 0.6, z: -40.6, r: 1.7 }, { x: 8.2, z: -43.4, r: 1.8 }, { x: 1.2, z: -48.6, r: 1.6 }],
  spawns: [
    { id: 'road-1', kind: 'straggler', x: 1.4, z: -11.5, yaw: 0, behaviour: 'kneel', hp: 62 },
    { id: 'gate-1', kind: 'straggler', x: 3.2, z: -23.4, yaw: 0.2, behaviour: 'idle', size: 0.98, tone: 0.85 },
    { id: 'gate-2', kind: 'straggler', x: 6.8, z: -25.4, yaw: -0.3, behaviour: 'idle', size: 1.02 },
    { id: 'lane-1', kind: 'straggler', x: 5.4, z: -47, yaw: Math.PI, behaviour: 'patrol', patrol: [[5.6, -49.6], [5, -42.6]], tone: 0.9 },
    { id: 'market-1', kind: 'straggler', x: -0.4, z: -63.6, yaw: 0.7, behaviour: 'kneel', waits: { fired: 't-market' }, tone: 0.85 },
    { id: 'market-2', kind: 'straggler', x: 6.8, z: -64.8, yaw: -0.5, behaviour: 'kneel', waits: { fired: 't-market' }, size: 1.03 },
    { id: 'market-3', kind: 'straggler', name: 'Ashbound Drill Master', x: 3, z: -69.4, yaw: 0, behaviour: 'kneel', waits: { slain: ['market-1', 'market-2'], n: 1 }, hp: 150, size: 1.1, tone: 0.7 },
  ],
  interactables: [
    { id: 'gourd-1', kind: 'supply', heals: 1, x: -6, z: -36.8, radius: 1.9, prompt: 'Take the healing draught' },
    { id: 'lore-plaque', kind: 'lore', x: 13.2, z: -51.2, radius: 2.4, prompt: 'Read the bronze plaque', loreId: 'plaque' },
    { id: 'lore-tree', kind: 'lore', x: -3, z: -45.2, radius: 1.9, prompt: 'Touch the council tree', loreId: 'tree' },
  ],
  barriers: [{ id: 'market-ash', look: 'ash', x: 1.2, y: terrainHeight(1.2, -73), z: -73, w: 15.5, h: 3.4, opens: { slain: ['market-1', 'market-2', 'market-3'] } }],
  triggers: [
    { id: 't-field', minX: -20, maxX: 20, minZ: -2.5, maxZ: 3.5, actions: [{ type: 'say', lines: 'ashfolk' }] },
    { id: 't-first', minX: -20, maxX: 20, minZ: -12, maxZ: -3.5, actions: [{ type: 'say', lines: 'firstEnemy' }] },
    { id: 't-gate', minX: -20, maxX: 20, minZ: -19, maxZ: -14, actions: [{ type: 'hint', text: 'dodge' }] },
    { id: 't-village', minX: -30, maxX: 30, minZ: -38, maxZ: -31.5, actions: [{ type: 'checkpoint', id: 'village' }, { type: 'place', title: 'The Ashen Village', subtitle: 'Nine hundred hearths, and not one lit' }, { type: 'say', lines: 'village' }] },
    { id: 't-stealth', minX: -30, maxX: 30, minZ: -41, maxZ: -37, actions: [{ type: 'hint', text: 'stealth' }, { type: 'say', lines: 'alone' }] },
    { id: 't-before-market', minX: -30, maxX: 30, minZ: -56.5, maxZ: -52.5, actions: [{ type: 'checkpoint', id: 'market' }, { type: 'place', title: 'The Royal Market', subtitle: 'Where the kingdom once traded' }] },
    { id: 't-market', minX: -30, maxX: 30, minZ: -66, maxZ: -60.2, actions: [{ type: 'say', lines: 'ambush' }, { type: 'hint', text: 'parry' }] },
  ],
  objectives: [
    { id: 'shelter', text: 'Leave the shelter', at: { x: 0.6, z: -4 }, done: { past: -3 }, begin: [{ type: 'hint', text: 'move' }] },
    { id: 'road', text: 'Defeat the Ashbound in the road', at: { who: ['road-1'] }, done: { slain: ['road-1'] }, begin: [{ type: 'hint', text: 'fists' }] },
    { id: 'escape', text: 'Escape the abandoned settlement', at: { x: 3.2, z: -63 }, done: { past: -60.2 } },
    { id: 'ambush', text: 'Survive the ambush', at: { who: ['market-1', 'market-2', 'market-3'] }, done: { slain: ['market-1', 'market-2', 'market-3'] }, then: [{ type: 'say', lines: 'afterAmbush' }, { type: 'text', id: 'hunter' }] },
  ],
};
