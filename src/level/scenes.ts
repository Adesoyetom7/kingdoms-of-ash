import { terrainHeight } from './terrain';
import type { Cutscene } from './types';

const at = (x: number, z: number, up = 0) => ({ x, y: terrainHeight(x, z) + up, z });
const v = (x: number, y: number, z: number) => ({ x, y, z });

/** The same seven soldiers play both halves of the story: the king's guard, then what the Ash made of them. */
const GUARD = ['yard-1', 'yard-2', 'yard-3', 'market-1', 'market-2', 'village-1', 'road-1'] as const;
/** Two ranks along the road to the Bronze Gate. */
const rank = (i: number) => i === 6 ? { x: 0, z: -137.6 } : ({ x: i % 2 ? 2.5 : -2.5, z: -125.5 - Math.floor(i / 2) * 3.4 });

/**
 * The opening, a little over a minute. Every line of narration has its own picture, and people act it out: the king's guard at the gate;
 * the heir kneeling to the oath; the same guard turned by the Ash; the throne taken; the heir run down and left for dead; and the man who wakes years later.
 * Its last picture is the one play begins from.
 */
export const OPENING: Cutscene = {
  id: 'opening', leave: { x: -1.8, z: 8.4, yaw: Math.PI },
  shots: [
    // A. Before the ashes: the palace, the guard, the heir and the oath
    { mood: 'before', in: 2.2, even: true, fov: 38, duration: 5.4, from: v(7, 15, -66), to: v(3, 17, -76), look: v(0, 46, -240), lookTo: v(0, 52, -240) },
    { mood: 'before', even: true, fov: 40, duration: 5.4, from: v(-0.4, 6.7, -117), to: v(0, 7.0, -121), look: v(0, 6.9, -140) },
    { mood: 'before', even: true, fov: 36, out: 0.6, duration: 5.4, from: v(-2.2, 6.4, -78.2), to: v(-3.0, 6.3, -78.9), look: v(-5, 5.8, -82.8) },
    // B. The night it fell: the same guard, the throne, the hunt, the heir left for dead
    { mood: 'fall', in: 0.5, even: true, fov: 38, duration: 4.6, from: v(0, 6.6, -117.5), to: v(0, 6.3, -116.9), look: v(0, 6.3, -140) },
    { mood: 'fall', even: true, fov: 44, duration: 3.6, from: v(4.4, 11.8, -178.4), to: v(2.6, 11.9, -180), look: v(0, 11.3, -194) },
    { mood: 'fall', even: true, fov: 42, duration: 3.8, from: at(2.6, -15.5, 1.5), to: at(2.5, -14.2, 1.4), look: at(4.5, -32, 1.3) },
    { mood: 'fall', even: true, fov: 40, out: 1.2, duration: 4.8, from: at(0.6, -9.4, 1.1), to: at(0.2, -8.9, 1.9), look: at(2.8, -14.6, 0.7) },
    // C. The one they missed
    { mood: 'shelter', in: 1.8, even: true, fov: 44, duration: 5, from: v(-1.3, 2.5, 12.6), to: v(-1.5, 2.1, 12.9), look: v(-2.5, 0.35, 14.4) },
    { mood: 'shelter', even: true, fov: 36, duration: 6.5, from: v(-0.6, 0.9, 12.9), to: v(-0.9, 1.0, 13.0), look: v(-2.4, 0.4, 14.3), lookTo: v(-2.4, 0.55, 14.3) },
    { mood: 'shelter', even: true, fov: 40, duration: 5, from: v(-0.3, 1.2, 12.7), to: v(-0.5, 1.5, 12.7), look: v(-2.3, 1.0, 14.2), lookTo: v(-2.2, 1.5, 14.1) },
    { mood: 'shelter', even: true, fov: 30, duration: 7, from: v(-1.3, 1.75, 12.3), to: v(-1.4, 1.78, 12.5), look: v(-2.0, 1.72, 14.1) },
    // D. What is left
    { mood: 'shelter', fov: 44, duration: 5.5, even: true, from: v(-2.3, 1.9, 15.2), to: v(-2.1, 1.9, 13.6), look: v(-1.8, 1.5, 8.6) },
    { fov: 46, duration: 13, from: v(-3.6, 2.2, 11.2), to: v(0.6, 8.6, 13.2), look: v(-1, 2.2, -6), lookTo: v(1.6, 10.5, -60) },
  ],
  acts: [
    ...GUARD.map((who, i) => ({ at: 0, who, ...rank(i), yaw: i === 6 ? 0 : i % 2 ? -Math.PI / 2 : Math.PI / 2, ember: 0 })),
    { at: 0, x: -5, z: -81.9, y: 5, yaw: Math.PI, clip: 'kneel', rate: 0.3 },
    { at: 10.8, who: 'yard-1', x: -7.3, z: -80.5, yaw: 2.6, ember: 0 },
    // The same place, the same men
    ...GUARD.map((who, i) => ({ at: 16.2, who, ...rank(i), yaw: 0, ember: 3, armed: true })),
    ...GUARD.map((who, i) => ({ at: 17.4 + (i % 3) * 0.12, who, yaw: 0, walk: 1.15, ember: 3.4, armed: true })),
    ...([[-3.4, -186.4], [3.4, -186.4], [-1.7, -184.2], [1.7, -184.2]] as const).map(([x, z], i) => ({ at: 20.8, who: GUARD[i], x, z, yaw: Math.PI, kneel: true, ember: 2.6 })),
    { at: 20.8, who: 'guardian', x: 0, z: -189, yaw: Math.PI, kneel: true },
    // The hunt
    { at: 24.4, x: 4.7, z: -31.5, yaw: -0.1, walk: 1, run: true },
    ...([[3.7, -35.6], [5.7, -36.4], [4.7, -38.2]] as const).map(([x, z], i) => ({ at: 24.4, who: GUARD[i], x, z, yaw: 0, walk: 4.9, armed: true, ember: 3.4 })),
    { at: 28.2, x: 2.6, z: -14, yaw: 0.5, clip: 'dead', rate: 1.1 },
    ...([[1.0, -16.1, 0.75], [4.6, -15.6, -0.95], [3.2, -17.4, -0.15]] as const).map(([x, z, yaw], i) => ({ at: 28.2, who: GUARD[i], x, z, yaw, armed: true, ember: 3.4 })),
    ...[0, 1, 2].map((i) => ({ at: 31 + i * 0.15, who: GUARD[i], yaw: Math.PI + 0.1, walk: 1.2, ember: 3 })),
    // Years later
    ...[...GUARD, 'guardian'].map((who) => ({ at: 33, who, home: true })),
    { at: 33, x: -2.4, z: 14.2, yaw: 2.4, clip: 'wake', rate: 0.02 }, { at: 38.4, clip: 'wake', rate: 0.26 }, { at: 44.5, clip: 'arise', rate: 0.42 }, { at: 49.5, x: -2, z: 14.1, yaw: Math.PI - 0.12 },
    { at: 56.5, x: -1.8, z: 13.6, yaw: Math.PI, walk: 1 }, { at: 62, x: -1.8, z: 10.3, yaw: Math.PI, walk: 1 }, { at: 63.2, walk: 0 },
  ],
  cues: ([
    ...([[0.9, 1], [5.6, 2], [10.9, 3], [16.7, 4], [21.1, 5], [24.8, 6], [28.6, 7], [45, 8], [50.3, 9], [57.2, 10], [61.8, 11], [65.6, 12]] as const).map(([t, n]) => ({ at: t, type: 'say' as const, lines: `opening${n}` })),
    { at: 0.6, type: 'place', title: 'The Kingdom of Aderin', subtitle: 'Before the ashes' },
    { at: 11, type: 'place', title: 'Ade, heir to the throne', subtitle: 'Kneeling to the Oathkeeper, the sword of his fathers' },
    { at: 16.5, type: 'place', title: 'The night Obarun came', subtitle: 'The Ash turned the king\'s own guard' },
    { at: 24.6, type: 'place', title: 'The hunt for the heir', subtitle: 'By men who had sworn to protect him' },
    { at: 34.4, type: 'place', title: 'Years later', subtitle: 'A shelter outside the fallen kingdom' },
    { at: 70.2, type: 'place', title: 'Kingdoms of Ash', subtitle: 'Chapter I: The Fallen Homeland' },
  ] as NonNullable<Cutscene['cues']>).sort((p, q) => p.at - q.at),
};
// A scene is played in order of time.
OPENING.acts!.sort((p, q) => p.at - q.at);

/** The first of the Ashbound. He kneels in the middle of the road, and gets up when Ade comes near. */
export const FIRST_SOLDIER: Cutscene = {
  id: 'first-soldier', wakes: 'road-1', nameCard: 'ashbound', lines: 'firstEnemy',
  shots: [
    { even: true, fov: 38, duration: 3.1, from: at(3.0, -7.2, 1.1), to: at(2.7, -7.9, 1.25), look: at(1.4, -11.5, 1.0), lookTo: at(1.4, -11.5, 1.25) },
    { even: true, fov: 40, duration: 2.6, from: at(2.2, -8.5, 1.2), to: at(2.1, -8.9, 1.25), look: at(0.8, -11.5, 1.05) },
  ],
  acts: [{ at: 1.0, who: 'road-1', rise: true }],
};

/** He takes up the sword of his fathers. The gold wakes in it, runs out over the stones, and burns the growth off the causeway. */
export const OATHKEEPER: Cutscene = {
  id: 'oathkeeper', leave: { x: -5, z: -82, yaw: 0 },
  shots: [
    { even: true, fov: 36, duration: 4.8, from: v(-6.6, 5.6, -81.4), to: v(-6.3, 5.9, -81.1), look: v(-5, 6.0, -82.6), lookTo: v(-5, 6.4, -82.5) },
    { even: true, fov: 44, duration: 4.4, from: v(-5, 5.4, -79.4), to: v(-5, 5.8, -78.2), look: v(-5, 6.6, -83), lookTo: v(-5, 7.4, -84) },
    { even: true, fov: 42, duration: 3.6, from: v(3.6, 5.2, -85.4), to: v(3, 5, -86.2), look: v(0, 4.4, -92) },
  ],
  acts: [{ at: 0, x: -5, z: -82.4, yaw: 0, clip: 'claim', rate: 0.5 }, { at: 4.8, clip: 'shout', rate: 0.72 }, { at: 9.2, x: -5, z: -82, yaw: 0 }],
  cues: [{ at: 0.3, type: 'say', lines: 'oathkeeper' }, { at: 0.4, type: 'place', title: 'The Oathkeeper', subtitle: 'The sword of his fathers, kept for him' }, { at: 1.6, type: 'glow' }, { at: 6.4, type: 'surge' }, { at: 10.1, type: 'ward' }],
};
