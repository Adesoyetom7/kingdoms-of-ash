import { ash, at, broken, debris, deck, fallen, fire, gate, half, halfTurned, pillar, statue, turned, wall, type Act, type More } from '../build';
import type { Structure } from '../types';

export const COURT = { x: 0, z: -471, r: 16 };
const WALK = 10.05, S = -290;
/** The Throne Court: official walls in a ring, broken in different places, with the old columns standing inside them. */
const ring = (): Structure[] => {
  const out: Structure[] = [], N = 14, R = 20.4, A = COURT, forms: More[] = [{}, turned, { sunk: 0.7 }, halfTurned, { tone: 0.9 }, { mirror: true, sunk: 0.4 }, half];
  for (let i = 1; i < N; i++) {
    const a = (i / N) * Math.PI * 2, x = A.x + Math.sin(a) * R, z = A.z + Math.cos(a) * R; out.push({ kind: 'bound', x: A.x + Math.sin(a) * (R - 0.6), z: A.z + Math.cos(a) * (R - 0.6), yaw: a, len: 9.4, h: 9 });
    if (i === N / 2) continue; const f = forms[(i * 3) % forms.length]; out.push(wall(x, z, a + Math.PI + Math.sin(i * 5.1) * 0.06, 1.55 + 0.1 * Math.sin(i * 2.7), f));
    if (f.variant) for (const o of [0.07, 0.15]) out.push(debris(A.x + Math.sin(a + (f.mirror ? -o : o)) * (R - 0.4), A.z + Math.cos(a + (f.mirror ? -o : o)) * (R - 0.4), 1.9 - o * 3));
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2, x = A.x + Math.sin(a) * 16.6, z = A.z + Math.cos(a) * 16.6, b = a + 0.17;
    if ([2, 7, 9].includes(i)) out.push(...broken(x, z, 1.25, A.x + Math.sin(b) * 17.5, A.z + Math.cos(b) * 17.5, a + 1.3)); else out.push(pillar(x, z, 1.25, { lean: i === 4 ? 0.05 : 0, tone: 0.94 + 0.02 * (i % 4) }));
  }
  out.push(gate(0, A.z - 20.2, 1.55), { kind: 'glow', x: 0, z: A.z - 21, w: 5.6, h: 7.9 });
  for (const a of [0.62, 2.55, 3.73, 5.66]) out.push(fire(Math.sin(a) * 14.8, A.z + Math.cos(a) * 14.8, 1.2));
  return out;
};
const raise = (list: Structure[]): Structure[] => list.map((s) => ('z' in s ? { ...s, z: s.z + S } : s) as Structure);
/** ACT VI. The fortress: a silent field before the Bronze Gate, the palace stair, and the court where the king's general still stands. */
export const CITADEL: Act = {
  structures: [
    ...raise([
      { kind: 'banner', x: -8.6, z: -118.5, yaw: 0.3, h: 5.6 }, { kind: 'banner', x: 9.2, z: -118, yaw: -0.25, h: 5 }, { kind: 'banner', x: -14.4, z: -138.5, yaw: 0.8, h: 5.4 }, fallen(9.4, -139.8, -0.7, 1.15), fallen(-9.6, -121.2, 1.1, 1.1),
      { kind: 'spears', x: 9, z: -127.4, n: 8 }, { kind: 'spears', x: -10.8, z: -125.4, n: 7 }, { kind: 'spears', x: 2.4, z: -140.6, n: 5 }, { kind: 'cart', x: -14, z: -127.4, yaw: 0.5 },
      pillar(-5.8, -119.4, 1.3), pillar(5.8, -119.8, 1.3, { lean: 0.035 }), ...broken(-6.2, -126.2, 1.2, -8.9, -127.6, 1.9), pillar(6.4, -126.6, 1.2), pillar(-6.4, -133.4, 1.2, { lean: -0.03 }), ...broken(6.3, -133.6, 1.2, 8.6, -135.4, 0.35), pillar(-6.1, -139.6, 1.3), pillar(6.1, -139.8, 1.3),
      { kind: 'earthTower', x: -18, z: -122.4, yaw: 0.1, w: 5.4, h: 14, ruin: 0.1 }, wall(-17.2, -130.6, Math.PI / 2 + 0.08, 1.35, { ...halfTurned, tone: 0.92 }), { kind: 'earthTower', x: -18.4, z: -139, yaw: 0, w: 5, h: 17, ruin: 0.05 },
      wall(17.4, -122.8, -Math.PI / 2 + 0.1, 1.3, turned), wall(17.4, -131.2, -Math.PI / 2 - 0.06, 1.35, { sunk: 0.2, tone: 0.93 }), { kind: 'earthTower', x: 18.6, z: -140, yaw: 0, w: 5, h: 15, ruin: 0.2 },
      pillar(-12.4, -122.6, 0.95), statue(-13.4, -131.4, Math.PI / 2, 1.35), pillar(-12.3, -136, 0.95, { lean: 0.06 }),
      ash(-4.8, -142.8, 0, 'shield'), ash(-3.4, -143.3, 0.1, 'shield'), ash(3.6, -143.2, -0.1, 'shield'), ash(5, -142.6, 0, 'cower'), ash(-1.8, -128.6, 3.1, 'kneel'), ash(2.6, -131.2, 2.9, 'kneel'), ash(-3.6, -134.4, 3.3, 'stand'),
      { kind: 'corruption', x: 9.6, z: -131.4, r: 2 }, { kind: 'corruption', x: -11.5, z: -139.6, r: 1.8 }, debris(-9.4, -124, 1.5), debris(-14, -125, 1.7), debris(9.2, -123.4, 1.3), debris(-8.4, -136.4, 1.2), fire(-4, -140.6, 1.05), fire(4, -140.6, 1.05), fire(-9.8, -130.2, 1),
      gate(0, -144.6, 1.4), wall(-12, -145.6, 0.05, 1.6), wall(12, -145.8, -0.05, 1.6, turned), wall(-20.8, -144.6, 0.3, 1.5, { sunk: 0.4 }), wall(20.8, -144.8, -0.3, 1.5, { mirror: true, sunk: 0.6 }),
      wall(-5.9, -151, Math.PI / 2, 1.65, { y: 8 }), wall(5.9, -151, -Math.PI / 2, 1.65, { y: 8, mirror: true }), wall(-5.9, -158.4, Math.PI / 2, 1.6, { ...halfTurned, y: 10.9 }), wall(5.9, -158.2, -Math.PI / 2, 1.6, { ...half, y: 10.9 }),
      { kind: 'bound', x: -5, z: -154, yaw: Math.PI / 2, len: 16, h: 14 }, { kind: 'bound', x: 5, z: -154, yaw: Math.PI / 2, len: 16, h: 14 }, pillar(-4.4, -161.4, 1.25), pillar(4.4, -161.4, 1.25),
      { kind: 'banner', x: -4.4, z: -151, yaw: Math.PI / 2, h: 5 }, { kind: 'banner', x: 4.4, z: -151, yaw: -Math.PI / 2, h: 5 }, { kind: 'banner', x: -4.4, z: -157, yaw: Math.PI / 2, h: 5 }, { kind: 'banner', x: 4.4, z: -157, yaw: -Math.PI / 2, h: 5 },
      { kind: 'stairs', x: 0, z: -147.2, w: 9.6, n: 27, run: 0.4 },
      { kind: 'throne', x: 0, z: -195.2 }, statue(-6.4, -195.6, 0.25, 1.5), statue(6.4, -195.6, -0.25, 1.5), fallen(-12.8, -170.4, 0.9, 1.2), fallen(13.2, -171.2, -0.8, 1.1), { kind: 'corruption', x: 0, z: -193.4, r: 2.6 }, { kind: 'corruption', x: -13, z: -187, r: 1.8 }, { kind: 'corruption', x: 13.4, z: -177, r: 1.7 },
      { kind: 'spears', x: -13.6, z: -174.6, n: 7 }, { kind: 'spears', x: 13.2, z: -188.6, n: 6 }, ash(-6.4, -192.8, 0.6, 'kneel'), ash(6.4, -192.8, -0.6, 'kneel'),
    ]),
    ...deck(13.5, -420, 4.3, 12, ['s', 'n'], WALK), ...ring(),
  ],
  checkpoints: [{ id: 'field', name: 'The Warfield', x: 0, z: -406.5, yaw: Math.PI }, { id: 'court', stocked: true, name: 'The palace stair', x: 0, z: -442, yaw: Math.PI }],
  interactables: [
    { id: 'winch', kind: 'winch', x: -9.4, z: -432.6, radius: 2.3, prompt: 'Turn the gate winch' },
    { id: 'gourd-7', kind: 'supply', heals: 2, arrows: 10, x: 13.6, z: -420, y: WALK, radius: 2, prompt: 'Take the last of the garrison\'s stores' },
    { id: 'lore-order', kind: 'lore', x: -12.2, z: -417.6, radius: 2.2, prompt: 'Read the General\'s order', loreId: 'order' },
  ],
  arenas: [{ id: 'court', ...COURT, boss: 'general', seals: [{ x: 0, z: -451.4, half: 4 }] }],
  spawns: [{ id: 'general', kind: 'general', x: 0, z: -476.5, yaw: 0, behaviour: 'kneel' }],
  triggers: [
    { id: 't-field-2', minX: -18, maxX: 18, minZ: -410, maxZ: -405, actions: [{ type: 'checkpoint', id: 'field' }, { type: 'place', title: 'The Warfield', subtitle: 'Before the Bronze Gate' }, { type: 'say', lines: 'yard' }] },
    { id: 't-stair', minX: -6, maxX: 6, minZ: -443, maxZ: -439, actions: [{ type: 'checkpoint', id: 'court' }, { type: 'say', lines: 'procession' }] },
    { id: 't-court', minX: -8, maxX: 8, minZ: -462, maxZ: -456.5, when: { not: { slain: ['general'] } }, actions: [{ type: 'cutscene', id: 'general-intro' }] },
  ],
  objectives: [
    { id: 'field', text: 'Cross the Warfield', at: { x: 0, z: -420 }, done: { any: [{ past: -417 }, { taken: 'winch' }] } },
    { id: 'gate', text: 'Open the Bronze Gate', at: { item: 'winch' }, done: { taken: 'winch' } },
    { id: 'court', text: 'Enter the Throne Court', at: { x: 0, z: -459.5 }, done: { seen: 'general-intro' } },
    { id: 'general', text: 'Defeat the Hollow General', at: { who: ['general'] }, done: { slain: ['general'] }, then: [{ type: 'cutscene', id: 'general-falls' }] },
  ],
  cutscenes: [
    { id: 'gate', shots: [{ from: at(-3.4, -425.5, 1.5), to: at(-2.6, -424.6, 1.9), look: at(0, -436, 3), lookTo: at(0, -436, 4.4), duration: 4.2 }], lines: 'gateOpen' },
    { id: 'general-intro', wakes: 'general', lines: 'generalIntro', nameCard: 'general', acts: [{ at: 0, x: 0, z: -462, yaw: Math.PI }, { at: 4.6, who: 'general', rise: true }], then: [{ type: 'hint', text: 'general' }], shots: [
      { even: true, fov: 46, duration: 4.4, from: at(0.4, -459, 2.6), to: at(0.3, -464.5, 2.2), look: at(0, -476.5, 1.6) },
      { even: true, fov: 34, duration: 3.4, from: at(2.2, -473, 0.9), to: at(1.9, -473.2, 1.3), look: at(0, -476.5, 1.3), lookTo: at(0, -476.5, 2.2) },
      { even: true, fov: 44, duration: 3, from: at(-1.9, -460, 1.5), to: at(-1.7, -460.4, 1.5), look: at(0, -476.5, 1.9) },
    ] },
    { id: 'general-falls', lines: 'generalFalls', leave: { x: 0.2, z: -470, yaw: Math.PI }, acts: [
      { at: 0, x: 0.2, z: -469.4, yaw: Math.PI }, { at: 0, who: 'general', x: 0, z: -472, yaw: 0, spent: true, ember: 0.55 }, { at: 9, who: 'general', spent: true, ember: 0.34 }, { at: 17, who: 'general', spent: true, ember: 0.18 }, { at: 23, who: 'general', spent: true, ember: 0.06 }, { at: 28.2, who: 'general', falls: true, ember: 0 },
    ], shots: [
      { even: true, fov: 38, duration: 4.9, from: at(4.9, -470.2, 1.5), to: at(4.3, -470.4, 1.45), look: at(0, -470.9, 1.15) },
      { even: true, fov: 30, duration: 3.9, from: at(1.35, -468.4, 1.75), to: at(1.2, -468.7, 1.7), look: at(0, -472, 1.5) },
      { even: true, fov: 30, duration: 3.2, from: at(-1.5, -471.4, 1.35), to: at(-1.35, -471.3, 1.38), look: at(0.2, -469.4, 1.22) },
      { even: true, fov: 29, duration: 5.1, from: at(-1.5, -469.3, 1.25), to: at(-1.1, -469.7, 1.25), look: at(0, -472, 1.72) },
      { even: true, fov: 30, duration: 2.9, from: at(-1.3, -471.2, 1.4), look: at(0.2, -469.4, 1.22) },
      { even: true, fov: 29, duration: 7.2, from: at(1.7, -469.5, 1.15), to: at(1.1, -470, 1.2), look: at(0, -472, 1.72) },
      { even: true, fov: 40, duration: 6.3, from: at(4.2, -468.4, 1.1), to: at(5.4, -467.2, 2.6), look: at(0, -471.4, 0.8), lookTo: at(0, -471.6, 0.5) },
    ], then: [{ type: 'text', id: 'whispering' }, { type: 'end' }] },
  ],
};
