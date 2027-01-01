import { terrainHeight } from './terrain';
import type { Cutscene } from './types';

const at = (x: number, z: number, up = 0) => ({ x, y: terrainHeight(x, z) + up, z });
const v = (x: number, y: number, z: number) => ({ x, y, z });

/** The opening, a little over a minute: the kingdom that was, the night it fell, the one they missed, and what is left of it all. Its last picture is the one play begins from. */
export const OPENING: Cutscene = {
  id: 'opening', leave: { x: -1.8, z: 8.4, yaw: Math.PI },
  shots: [
    // A. Before the ashes
    { mood: 'before', in: 2.2, even: true, fov: 38, duration: 5.4, from: v(7, 15, -66), to: v(3, 17, -76), look: v(0, 46, -240), lookTo: v(0, 52, -240) },
    { mood: 'before', even: true, fov: 40, duration: 5.4, from: v(-2.4, 6.6, -117), to: v(-0.9, 7.4, -122), look: v(0.6, 9, -144), lookTo: v(0.1, 9.8, -144) },
    { mood: 'before', even: true, fov: 34, out: 0.9, duration: 5.4, from: v(-3.2, 6.1, -78.4), to: v(-4.4, 6.0, -80.4), look: v(-5, 5.7, -83.4), lookTo: v(-5, 5.8, -83.4) },
    // B. The fall
    { mood: 'fall', in: 0.5, even: true, fov: 40, duration: 4.6, from: v(4.6, 11.4, -169), to: v(2.4, 11, -173.5), look: v(0, 11.6, -194) },
    { mood: 'fall', even: true, fov: 36, duration: 3.6, from: v(-4.4, 10.5, -187.6), to: v(-3, 10.7, -189), look: v(0, 12.6, -196) },
    { mood: 'fall', even: true, fov: 40, duration: 3.8, from: at(8.9, -7.4, 1.0), to: at(8.3, -6.8, 0.95), look: at(5.5, -4.2, 1.05) },
    { mood: 'fall', even: true, fov: 38, out: 1.1, duration: 4.8, from: at(-2.6, 0.6, 0.7), to: at(-3.1, -0.1, 1.5), look: at(-5.6, -3.4, 1.4), lookTo: at(-5.6, -3.4, 3.3) },
    // C. The one they missed
    { mood: 'waking', in: 1.8, even: true, fov: 44, duration: 5, from: v(-1.3, 2.5, 12.6), to: v(-1.5, 2.1, 12.9), look: v(-2.5, 0.35, 14.4) },
    { mood: 'waking', even: true, fov: 36, duration: 6.5, from: v(-0.6, 0.9, 12.9), to: v(-0.9, 1.0, 13.0), look: v(-2.4, 0.4, 14.3), lookTo: v(-2.4, 0.55, 14.3) },
    { mood: 'waking', even: true, fov: 40, duration: 5, from: v(-0.3, 1.2, 12.7), to: v(-0.5, 1.5, 12.7), look: v(-2.3, 1.0, 14.2), lookTo: v(-2.2, 1.5, 14.1) },
    { mood: 'waking', even: true, fov: 30, duration: 7, from: v(-1.3, 1.75, 12.3), to: v(-1.4, 1.78, 12.5), look: v(-2.0, 1.72, 14.1) },
    // D. What is left
    { mood: 'waking', fov: 44, duration: 5.5, even: true, from: v(-2.3, 1.9, 15.2), to: v(-2.1, 1.9, 13.6), look: v(-1.8, 1.5, 8.6) },
    { fov: 46, duration: 13, from: v(-3.6, 2.2, 11.2), to: v(0.6, 8.6, 13.2), look: v(-1, 2.2, -6), lookTo: v(1.6, 10.5, -60) },
  ],
  acts: [
    { at: 33, x: -2.4, z: 14.2, yaw: 2.4, clip: 'wake', rate: 0.02 }, { at: 38.4, clip: 'wake', rate: 0.26 }, { at: 44.5, clip: 'arise', rate: 0.42 }, { at: 49.5, x: -2, z: 14.1, yaw: Math.PI - 0.12 },
    { at: 56.5, x: -1.8, z: 13.6, yaw: Math.PI, walk: 1 }, { at: 62, x: -1.8, z: 10.3, yaw: Math.PI, walk: 1 }, { at: 63.2, walk: 0 },
  ],
  cues: [
    ...([[0.9, 1], [5.6, 2], [10.9, 3], [16.7, 4], [21.1, 5], [24.8, 6], [28.6, 7], [45, 8], [50.3, 9], [57.2, 10], [61.8, 11], [65.6, 12]] as const).map(([t, n]) => ({ at: t, type: 'say' as const, lines: `opening${n}` })),
    { at: 70.2, type: 'place', title: 'Kingdoms of Ash', subtitle: 'Chapter I: The Fallen Homeland' },
  ],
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
  cues: [{ at: 0.3, type: 'say', lines: 'oathkeeper' }, { at: 1.6, type: 'glow' }, { at: 6.4, type: 'surge' }, { at: 10.1, type: 'ward' }],
};
