import type { EnemyKind } from '../../config/enemies';
import { pose, type Clip, type Key, type Pose, type PoseSpec } from './pose';

export type Kind = 'ade' | EnemyKind;

const REST = pose(null, {
  handR: [-0.3, 0.86, 0.06], blade: [-0.12, -0.5, 0.86], handL: [0.3, 0.86, 0.06], palmL: [0, 0, 1],
  footL: [0.11, 0, 0.05], footR: [-0.12, 0, -0.05], elbowOut: 0.5,
});

/** Neutral stances. `relaxed` is out of combat, `ready` is what every attack starts from and returns to. */
const OWN: Record<Exclude<Kind, 'straggler' | 'commander' | 'general'>, { relaxed: Pose; ready: Pose; guard: Pose }> = {
  ade: {
    relaxed: pose(REST, { hip: [0, -0.02, 0], spine: [0.03, -0.05, 0], handR: [-0.31, 0.84, 0.02], blade: [-0.18, -0.62, 0.55] }),
    ready: pose(REST, { hip: [0, -0.1, 0], hipRot: [0.05, -0.3, 0], spine: [0.1, -0.1, 0], handR: [-0.3, 1.0, 0.24], blade: [0.28, 0.5, 0.82], handL: [0.24, 1.05, 0.26], palmL: [-0.4, 0.3, 0.8], footL: [0.12, 0, 0.24], footR: [-0.17, 0, -0.2] }),
    guard: pose(REST, { hip: [0, -0.15, -0.03], hipRot: [0.02, -0.35, 0], spine: [0.08, 0.05, 0], handR: [-0.24, 1.22, 0.38], blade: [0.93, 0.36, 0.08], handL: [0.3, 1.36, 0.34], palmL: [0, 0.2, 0.95], footL: [0.13, 0, 0.28], footR: [-0.18, 0, -0.24], elbowOut: 0.9 }),
  },
  soldier: {
    relaxed: pose(REST, { hip: [0, -0.05, 0], spine: [0.24, 0.1, 0.05], head: [0.22, 0, 0.12], handR: [-0.34, 0.8, 0.05], blade: [-0.1, -0.75, 0.5], handL: [0.28, 0.82, 0.12] }),
    ready: pose(REST, { hip: [0, -0.1, 0], hipRot: [0.05, -0.25, 0], spine: [0.2, 0, 0.04], handR: [-0.34, 1.06, 0.2], blade: [0.1, 0.75, 0.62], handL: [0.3, 1.02, 0.3], palmL: [0, 0.2, 0.9], footL: [0.13, 0, 0.22], footR: [-0.17, 0, -0.2] }),
    guard: pose(REST, { hip: [0, -0.12, 0], handR: [-0.2, 1.2, 0.36], blade: [0.9, 0.4, 0.05], handL: [0.3, 1.3, 0.32], footL: [0.13, 0, 0.24], footR: [-0.17, 0, -0.2] }),
  },
  brute: {
    relaxed: pose(REST, { hip: [0, -0.08, 0], spine: [0.34, 0.12, 0.06], head: [0.1, 0, 0], handR: [-0.46, 0.8, 0.12], blade: [-0.2, -0.45, 0.85], handL: [0.44, 0.78, 0.2], footL: [0.2, 0, 0.08], footR: [-0.2, 0, -0.08], elbowOut: 1 }),
    ready: pose(REST, { hip: [0, -0.13, 0], spine: [0.38, -0.1, 0], handR: [-0.44, 0.96, 0.24], blade: [-0.35, 0.55, 0.6], handL: [0.44, 0.92, 0.34], footL: [0.22, 0, 0.2], footR: [-0.23, 0, -0.18], elbowOut: 1 }),
    guard: pose(REST, { hip: [0, -0.13, 0], spine: [0.3, 0, 0], handR: [-0.3, 1.2, 0.35], blade: [0.9, 0.3, 0.1], footL: [0.22, 0, 0.2], footR: [-0.23, 0, -0.18] }),
  },
  guardian: {
    relaxed: pose(REST, { hip: [0, -0.03, 0], spine: [0.02, -0.1, 0], handR: [-0.36, 0.88, 0.05], blade: [-0.3, -0.55, 0.7], footL: [0.13, 0, 0.1], footR: [-0.15, 0, -0.1] }),
    ready: pose(REST, { hip: [0, -0.07, 0], hipRot: [0, -0.4, 0], spine: [0.04, -0.15, 0], handR: [-0.36, 0.98, 0.14], blade: [-0.32, -0.3, 0.9], handL: [0.26, 1.06, 0.2], palmL: [-0.3, 0.2, 0.9], footL: [0.12, 0, 0.26], footR: [-0.18, 0, -0.24] }),
    guard: pose(REST, { hip: [0, -0.12, 0], hipRot: [0, -0.3, 0], handR: [-0.2, 1.36, 0.36], blade: [0.72, -0.62, 0.2], handL: [0.3, 1.1, 0.34], footL: [0.13, 0, 0.28], footR: [-0.18, 0, -0.24], elbowOut: 0.9 }),
  },
};

/** Kinds whose own body is the official model; these stand in only when its file is missing. */
export const STANCE: Record<Kind, { relaxed: Pose; ready: Pose; guard: Pose }> = { ...OWN, straggler: OWN.soldier, commander: OWN.soldier, general: OWN.guardian };

const key = (from: Pose) => (u: number, s: PoseSpec, e: Key['e'] = 'io'): Key => ({ u, p: pose(from, s), e });

// ---- Strike shapes. `big` exaggerates the windup so enemy attacks read from across a fight. ----------------
type Shape = (st: Pose, big?: number) => Clip;

const slashRL: Shape = (st, big = 1) => { const k = key(st); return [
  k(0, {}),
  k(0.62, { hip: [-0.03, -0.12, -0.07 * big], hipRot: [0, -0.55 * big, 0], spine: [0.02, -0.75 * big, -0.08], handR: [-0.58, 1.38 + 0.06 * big, -0.14], blade: [-0.45, 0.72, -0.5], handL: [0.12, 1.2, 0.36], footL: [0.13, 0, 0.18], footR: [-0.18, 0, -0.26] }, 'out'),
  k(1, { hip: [-0.02, -0.13, -0.04], hipRot: [0, -0.5 * big, 0], spine: [0.04, -0.85 * big, -0.08], handR: [-0.62, 1.42, -0.18], blade: [-0.6, 0.45, -0.66], handL: [0.1, 1.2, 0.36], footL: [0.13, 0, 0.3], footR: [-0.18, 0, -0.26] }, 'io'),
  k(1.5, { hip: [0, -0.15, 0.08], hipRot: [0.05, 0, 0], spine: [0.14, 0.1, 0], handR: [-0.2, 1.18, 0.62], blade: [-0.3, -0.02, 0.95], handL: [0.36, 1.05, 0.05], footL: [0.13, 0, 0.42], footR: [-0.18, 0, -0.3] }, 'in'),
  k(2, { hip: [0.03, -0.17, 0.12], hipRot: [0.06, 0.4, 0], spine: [0.18, 0.7, 0.06], handR: [0.32, 0.95, 0.42], blade: [0.93, -0.22, 0.2], handL: [0.4, 0.95, -0.18], footL: [0.13, 0, 0.42], footR: [-0.2, 0, -0.32] }, 'out'),
  k(2.35, { hip: [0.03, -0.17, 0.12], hipRot: [0.06, 0.45, 0], spine: [0.18, 0.78, 0.06], handR: [0.38, 0.92, 0.34], blade: [0.85, -0.32, -0.3], handL: [0.4, 0.95, -0.2], footL: [0.13, 0, 0.42], footR: [-0.2, 0, -0.3] }, 'out'),
  k(3, {}, 'io'),
]; };

const slashLR: Shape = (st, big = 1) => { const k = key(st); return [
  k(0, {}),
  k(1, { hip: [0.03, -0.14, -0.02], hipRot: [0, 0.4 * big, 0], spine: [0.08, 0.85 * big, 0.05], handR: [0.34, 1.24, 0.24], blade: [0.66, 0.42, -0.6], handL: [0.36, 1.0, -0.1], footL: [0.15, 0, 0.18], footR: [-0.16, 0, 0.08] }, 'out'),
  k(1.5, { hip: [0, -0.16, 0.08], hipRot: [0.05, 0, 0], spine: [0.12, -0.05, 0], handR: [-0.12, 1.12, 0.64], blade: [0.2, 0.02, 0.98], handL: [0.34, 0.98, 0.1], footL: [0.15, 0, -0.1], footR: [-0.16, 0, 0.34] }, 'in'),
  k(2, { hip: [-0.03, -0.17, 0.1], hipRot: [0.04, -0.35, 0], spine: [0.1, -0.6, -0.05], handR: [-0.64, 1.08, 0.3], blade: [-0.94, 0.1, 0.2], handL: [0.26, 0.98, 0.34], footL: [0.16, 0, -0.22], footR: [-0.16, 0, 0.38] }, 'out'),
  k(2.35, { hip: [-0.03, -0.17, 0.1], hipRot: [0.04, -0.4, 0], spine: [0.1, -0.68, -0.05], handR: [-0.64, 1.1, 0.16], blade: [-0.8, 0.25, -0.5], handL: [0.26, 0.98, 0.34], footL: [0.16, 0, -0.22], footR: [-0.16, 0, 0.38] }, 'out'),
  k(3, {}, 'io'),
]; };

const thrust: Shape = (st, big = 1) => { const k = key(st); return [
  k(0, {}),
  k(0.7, { hip: [-0.02, -0.18, -0.12 * big], hipRot: [0.02, -0.65, 0], spine: [0.08, -0.6 * big, 0], handR: [-0.36, 1.24, -0.28], blade: [0.12, 0.04, 0.99], handL: [0.1, 1.24, 0.5], palmL: [0, 0, 1], footL: [0.12, 0, 0.26], footR: [-0.16, 0, -0.3] }, 'out'),
  k(1, { hip: [-0.02, -0.2, -0.12 * big], hipRot: [0.02, -0.7, 0], spine: [0.1, -0.68 * big, 0], handR: [-0.38, 1.24, -0.33], blade: [0.12, 0.04, 0.99], handL: [0.1, 1.26, 0.5], footL: [0.12, 0, 0.3], footR: [-0.16, 0, -0.3] }, 'io'),
  k(1.6, { hip: [0, -0.24, 0.24], hipRot: [0.12, 0.1, 0], spine: [0.18, 0.4, 0], handR: [-0.06, 1.24, 0.76], blade: [0.02, 0.0, 1], handL: [0.4, 1.05, -0.2], footL: [0.12, 0, 0.6], footR: [-0.18, 0, -0.42] }, 'in'),
  k(2.3, { hip: [0, -0.24, 0.25], hipRot: [0.12, 0.12, 0], spine: [0.2, 0.44, 0], handR: [-0.05, 1.22, 0.78], blade: [0.02, -0.03, 1], handL: [0.4, 1.02, -0.24], footL: [0.12, 0, 0.6], footR: [-0.18, 0, -0.42] }, 'lin'),
  k(3, {}, 'io'),
]; };

const overhead: Shape = (st, big = 1) => { const k = key(st); return [
  k(0, {}),
  k(0.75, { hip: [0, -0.04, -0.08], hipRot: [-0.05, -0.2, 0], spine: [-0.24 * big, -0.15, 0], handR: [-0.14, 1.86, 0.0], blade: [0.05, 0.5, -0.86], gripL: 1, footL: [0.14, 0, 0.12], footR: [-0.17, 0, -0.25], elbowOut: 0.9 }, 'out'),
  k(1, { hip: [0, -0.02, -0.08], hipRot: [-0.05, -0.2, 0], spine: [-0.3 * big, -0.15, 0], handR: [-0.14, 1.9, -0.06], blade: [0.05, 0.24, -0.97], gripL: 1, footL: [0.14, 0.06, 0.2], footR: [-0.17, 0, -0.25], elbowOut: 0.9 }, 'io'),
  k(1.45, { hip: [0, -0.14, 0.1], hipRot: [0.08, 0, 0], spine: [0.2, 0, 0], handR: [-0.07, 1.6, 0.52], blade: [0.02, 0.62, 0.78], gripL: 1, footL: [0.14, 0, 0.42], footR: [-0.18, 0, -0.32] }, 'in'),
  k(2, { hip: [0, -0.28, 0.16], hipRot: [0.18, 0.05, 0], spine: [0.55, 0.05, 0], handR: [-0.05, 0.82, 0.62], blade: [0, -0.42, 0.9], gripL: 1, footL: [0.14, 0, 0.46], footR: [-0.2, 0, -0.36] }, 'out'),
  k(2.45, { hip: [0, -0.28, 0.16], hipRot: [0.18, 0.05, 0], spine: [0.58, 0.05, 0], handR: [-0.05, 0.78, 0.6], blade: [0, -0.46, 0.88], gripL: 0.8, footL: [0.14, 0, 0.46], footR: [-0.2, 0, -0.36] }, 'lin'),
  k(3, {}, 'io'),
]; };

const spinCut: Shape = (st) => { const k = key(st); return [
  k(0, {}),
  k(1, { hip: [0, -0.24, 0], hipRot: [0.08, -0.6, 0], spine: [0.2, -0.8, 0], handR: [-0.5, 1.02, -0.26], blade: [-0.7, -0.05, -0.7], gripL: 0.6, footL: [0.16, 0, 0.26], footR: [-0.2, 0, -0.24] }, 'out'),
  k(2, { hip: [0, -0.26, 0.05], hipRot: [0.1, 0.2, 0], spine: [0.16, 0.4, 0], handR: [-0.3, 1.02, 0.56], blade: [-0.55, 0, 0.83], spin: 6.283, footL: [0.18, 0, 0.3], footR: [-0.22, 0, -0.28] }, 'lin'),
  k(2.3, { hip: [0, -0.26, 0.05], hipRot: [0.1, 0.4, 0], spine: [0.16, 0.7, 0], handR: [0.26, 0.98, 0.5], blade: [0.9, -0.05, 0.3], spin: 6.283, footL: [0.18, 0, 0.3], footR: [-0.22, 0, -0.28] }, 'out'),
  { u: 3, p: pose(st, { spin: 6.283 }), e: 'io' },
]; };

const slam: Shape = (st) => { const k = key(st); return [
  k(0, {}),
  k(0.72, { hip: [0, 0.0, -0.1], spine: [-0.35, 0, 0], handR: [-0.16, 1.92, -0.12], blade: [0, 0.5, -0.86], gripL: 1, footL: [0.24, 0, 0.16], footR: [-0.24, 0, -0.2], elbowOut: 1 }, 'out'),
  k(1, { hip: [0, 0.02, -0.12], spine: [-0.44, 0, 0], handR: [-0.16, 1.94, -0.2], blade: [0, 0.2, -0.98], gripL: 1, footL: [0.24, 0.1, 0.2], footR: [-0.24, 0, -0.2], elbowOut: 1 }, 'io'),
  k(1.5, { hip: [0, -0.2, 0.1], hipRot: [0.1, 0, 0], spine: [0.3, 0, 0], handR: [-0.08, 1.5, 0.6], blade: [0, 0.55, 0.83], gripL: 1, footL: [0.24, 0, 0.42], footR: [-0.25, 0, -0.26] }, 'in'),
  k(1.85, { hip: [0, -0.36, 0.14], hipRot: [0.2, 0, 0], spine: [0.75, 0, 0], handR: [-0.08, 0.62, 0.62], blade: [0, -0.5, 0.86], gripL: 1, footL: [0.24, 0, 0.46], footR: [-0.25, 0, -0.3] }, 'lin'),
  k(2.55, { hip: [0, -0.36, 0.14], hipRot: [0.2, 0, 0], spine: [0.8, 0, 0], handR: [-0.08, 0.6, 0.6], blade: [0, -0.5, 0.86], gripL: 1, footL: [0.24, 0, 0.46], footR: [-0.25, 0, -0.3] }, 'lin'),
  k(3, {}, 'io'),
]; };

const A = STANCE.ade.ready, S = STANCE.soldier.ready, B = STANCE.brute.ready, G = STANCE.guardian.ready;
/** Chained cuts start from where the previous one ended, not from the stance. */
const from = (clip: Clip, start: Clip): Clip => [{ u: 0, p: start.find((x) => x.u >= 2)!.p, e: 'lin' }, ...clip.slice(1)];

const cutRL = slashRL(G, 1), cutLR = slashLR(G, 1);
export const ATTACK_CLIPS: Record<string, Clip> = {
  light1: slashRL(A), light2: slashLR(A), light3: thrust(A), light4: overhead(A),
  heavy: overhead(A, 1.35), heavyBranch: spinCut(A), lunge: thrust(A, 1.1),
  soldierSlash: slashRL(S, 1.3), soldierDouble: slashRL(S, 1.15), soldierDouble2: slashLR(S, 1.2), soldierHeavy: slashRL(S, 1.5), soldierAnswer: slashRL(S, 1.2), soldierTriple: slashRL(S, 1.15), soldierTriple2: slashLR(S, 1.2), soldierTriple3: slashRL(S, 1.35),
  bruteSweep: slashRL(B, 1.45), bruteBackhand: slashLR(B, 1.3), bruteSlam: slam(B),
  eliteCut1: cutRL, eliteCut2: from(cutLR, cutRL), eliteCut3: overhead(G, 1.2),
  eliteDelay: slashRL(G, 1.5), eliteThrust: thrust(G, 1.5), eliteCounter: slashLR(G, 1.1),
  eliteAsh1: slashRL(G, 1.2), eliteAsh2: from(slashLR(G, 1.2), cutRL), eliteAshSlam: slam(G),
};

// ---- State poses and clips, keyed 0..1 over the state's duration unless noted --------------------------------
const kneelSpec: PoseSpec = { hip: [0, -0.45, -0.04], hipRot: [0.05, 0, 0], footL: [0.13, 0.03, -0.36], footR: [-0.14, 0.03, -0.38], pitchL: 0.9, pitchR: 0.9 };
const oneKnee: PoseSpec = { hip: [0, -0.38, 0], footL: [0.14, 0, 0.36], footR: [-0.15, 0.04, -0.42], pitchR: 0.9 };

export function stateClips(kind: Kind) {
  const st = STANCE[kind], k = key(st.ready);
  const broken = pose(st.ready, { ...kneelSpec, spine: [0.5, 0.15, 0.1], head: [0.5, 0, 0.1], handR: [-0.38, 0.5, 0.22], blade: [-0.2, -0.3, 0.9], handL: [0.3, 0.52, 0.3] });
  const lying = pose(st.ready, { hip: [0, -0.82, -0.1], hipRot: [-1.45, 0.2, 0], spine: [0.05, 0.1, 0.05], head: [-1.2, 0.4, 0], handR: [-0.62, 1.12, 0.2], blade: [-0.8, 0.5, 0.2], handL: [0.5, 1.5, 0.15], footL: [0.2, 0.05, 0.78], footR: [-0.16, 0.05, 0.72], pitchL: -0.9, pitchR: -0.9, spin: 0 });
  return {
    broken,
    guardHit: [k(0, { ...pickGuard(st.guard), hip: [0, -0.2, -0.14], spine: [-0.05, 0.05, 0], handR: [-0.24, 1.16, 0.26], blade: [0.9, 0.42, -0.05] }), { u: 1, p: st.guard, e: 'out' }] as Clip,
    deflect: [
      [k(0, { ...pickGuard(st.guard) }), k(0.25, { hip: [0, -0.12, 0.05], hipRot: [0, 0.1, 0], spine: [0.05, 0.4, 0], handR: [-0.3, 1.46, 0.55], blade: [0.55, 0.8, 0.2], handL: [0.3, 1.0, 0.1] }, 'snap'), k(1, {}, 'io')],
      [k(0, { ...pickGuard(st.guard) }), k(0.25, { hip: [0, -0.16, 0.05], hipRot: [0, -0.4, 0], spine: [0.1, -0.5, 0], handR: [-0.5, 1.12, 0.45], blade: [-0.3, 0.92, 0.2], handL: [0.3, 1.1, 0.3] }, 'snap'), k(1, {}, 'io')],
    ] as Clip[],
    heal: [k(0, {}), k(0.4, { spine: [-0.08, 0, 0], head: [-0.3, 0, 0], handL: [0.08, 1.5, 0.24], palmL: [-0.3, 0.9, 0.2], handR: [-0.34, 0.86, 0.05], blade: [-0.2, -0.6, 0.6] }), k(0.75, { spine: [-0.14, 0, 0], head: [-0.4, 0, 0], handL: [0.05, 1.54, 0.2], palmL: [-0.5, 0.8, -0.1], handR: [-0.34, 0.86, 0.05], blade: [-0.2, -0.6, 0.6] }), k(1, {})] as Clip,
    pray: [k(0, {}), k(0.3, { ...oneKnee, spine: [0.3, 0, 0], head: [0.5, 0, 0], handR: [-0.2, 0.62, 0.42], blade: [0, -0.96, 0.25], handL: [0.08, 0.92, 0.42], palmL: [0, 0.8, 0.5] }), k(0.78, { ...oneKnee, spine: [0.34, 0, 0], head: [0.55, 0, 0], handR: [-0.2, 0.62, 0.42], blade: [0, -0.96, 0.25], handL: [0.06, 0.96, 0.44], palmL: [0, 0.8, 0.5] }), k(1, {})] as Clip,
    crank: [k(0, {}), ...[0.15, 0.35, 0.55, 0.75, 0.9].map((u, i) => k(u, { hip: [0, -0.2, 0.05], spine: [0.45, i % 2 ? 0.25 : -0.25, 0], handR: [-0.16, i % 2 ? 1.25 : 0.8, 0.56], blade: [0.2, -0.6, -0.7], handL: [0.18, i % 2 ? 0.8 : 1.25, 0.56], footL: [0.18, 0, 0.3], footR: [-0.2, 0, -0.3] })), k(1, {})] as Clip,
    reach: [k(0, {}), k(0.5, { handL: [0.08, 1.3, 0.55], palmL: [0, 1, 0.2], spine: [0.12, -0.2, 0] }), k(1, {})] as Clip,
    roll: [
      k(0, {}), k(0.12, { hip: [0, -0.3, 0.05], spine: [0.7, 0, 0], handR: [-0.3, 0.6, 0.4], handL: [0.25, 0.5, 0.45], tumble: 0.5 }, 'out'),
      k(0.3, { hip: [0, -0.42, 0], spine: [1.0, 0, 0], head: [0.8, 0, 0], handR: [-0.34, 0.72, 0.3], blade: [-0.6, 0.1, 0.6], handL: [0.24, 0.62, 0.36], footL: [0.12, 0.22, 0.2], footR: [-0.12, 0.2, 0.14], tumble: 2.6 }, 'lin'),
      k(0.52, { hip: [0, -0.42, 0], spine: [1.0, 0, 0], head: [0.8, 0, 0], handR: [-0.34, 0.72, 0.3], blade: [-0.6, 0.1, 0.6], handL: [0.24, 0.62, 0.36], footL: [0.12, 0.2, 0.2], footR: [-0.12, 0.18, 0.14], tumble: 5.3 }, 'lin'),
      k(0.7, { hip: [0, -0.4, 0], spine: [0.6, 0, 0], handR: [-0.4, 0.7, 0.2], blade: [-0.7, -0.1, 0.4], handL: [0.24, 0.5, 0.4], footL: [0.13, 0, 0.32], footR: [-0.16, 0, -0.24], tumble: 6.283 }, 'out'),
      { u: 1, p: pose(st.ready, { tumble: 6.283 }), e: 'io' },
    ] as Clip,
    hit: [k(0, { hip: [0, -0.12, -0.05] }), k(0.22, { hip: [0, -0.18, -0.12], spine: [-0.3, 0.3, 0.12], head: [-0.25, 0.3, 0.1], handR: [-0.48, 1.0, 0.05], blade: [-0.6, 0.3, 0.5], handL: [0.44, 1.08, 0.2] }, 'snap'), k(1, {})] as Clip,
    hitHeavy: [k(0, { hip: [0, -0.12, -0.05] }), k(0.2, { hip: [0, -0.26, -0.18], hipRot: [-0.15, 0.3, 0], spine: [-0.5, 0.5, 0.2], head: [-0.4, 0.4, 0.2], handR: [-0.6, 1.1, -0.1], blade: [-0.8, 0.4, 0.1], handL: [0.54, 1.2, 0.1], footL: [0.18, 0, 0.32], footR: [-0.2, 0, -0.42] }, 'snap'), k(0.55, { hip: [0, -0.24, -0.12], spine: [0.3, 0.2, 0.1], handR: [-0.4, 0.8, 0.1], footL: [0.18, 0, 0.3], footR: [-0.2, 0, -0.36] }), k(1, {})] as Clip,
    recoil: [k(0, {}), k(0.16, { hip: [0, -0.08, -0.14], hipRot: [-0.06, -0.3, 0], spine: [-0.34, -0.7, -0.1], head: [-0.2, 0, 0], handR: [-0.62, 1.7, -0.2], blade: [-0.6, 0.6, -0.5], handL: [0.42, 1.2, 0.2], footL: [0.15, 0, 0.3], footR: [-0.2, 0, -0.38] }, 'snap'), k(0.6, { hip: [0, -0.14, -0.1], spine: [0.2, -0.3, 0], handR: [-0.52, 1.0, -0.05], blade: [-0.6, -0.1, 0.5], footR: [-0.2, 0, -0.34] }), k(1, {})] as Clip,
    guardBreak: [k(0, { ...pickGuard(st.guard) }), k(0.14, { hip: [0, -0.14, -0.16], spine: [-0.4, -0.3, -0.1], head: [-0.3, 0, 0], handR: [-0.66, 1.3, -0.1], blade: [-0.8, 0.3, -0.3], handL: [0.56, 1.3, 0], footR: [-0.2, 0, -0.42] }, 'snap'), k(0.45, { hip: [0, -0.32, -0.05], spine: [0.6, 0, 0.1], head: [0.4, 0, 0], handR: [-0.42, 0.62, 0.2], blade: [-0.3, -0.4, 0.8], handL: [0.2, 0.62, 0.42], footR: [-0.2, 0, -0.36] }), k(0.8, { hip: [0, -0.3, -0.03], spine: [0.55, 0, 0.1], head: [0.4, 0, 0], handR: [-0.42, 0.64, 0.2], blade: [-0.3, -0.4, 0.8], handL: [0.2, 0.64, 0.42] }), k(1, {})] as Clip,
    knockdown: [
      k(0, {}), k(0.18, { hip: [0, -0.4, -0.25], hipRot: [-0.8, 0, 0], spine: [-0.1, 0, 0], handR: [-0.6, 1.2, 0.3], blade: [-0.7, 0.6, 0.2], handL: [0.6, 1.2, 0.3], footL: [0.18, 0.3, 0.5], footR: [-0.16, 0.2, 0.42], pitchL: -0.6, pitchR: -0.6 }, 'out'),
      { u: 0.34, p: lying, e: 'in' }, { u: 0.5, p: lying, e: 'lin' },
      k(0.76, { ...oneKnee, spine: [0.5, -0.2, 0], handR: [-0.4, 0.42, 0.2], blade: [-0.5, -0.1, 0.8], handL: [0.26, 0.5, 0.34] }), k(1, {}),
    ] as Clip,
    rise: [k(0, { ...oneKnee, spine: [0.55, 0, 0], head: [0.5, 0, 0], handR: [-0.24, 0.72, 0.4], blade: [0, -0.98, 0.15], handL: [0.12, 0.74, 0.4] }), k(0.35, { ...oneKnee, spine: [0.3, 0, 0], head: [-0.1, 0, 0], handR: [-0.24, 0.74, 0.4], blade: [0, -0.98, 0.15], handL: [0.12, 0.74, 0.4] }), k(1, {})] as Clip,
    dormant: pose(st.ready, { ...oneKnee, spine: [0.55, 0, 0], head: [0.5, 0, 0], handR: [-0.1, 0.8, 0.44], blade: [0, -0.995, 0.08], handL: [0.12, 0.84, 0.42], palmL: [-0.4, 0, 0.8], elbowOut: 0.8 }),
    phaseShift: [{ u: 0, p: broken, e: 'lin' }, { u: 0.25, p: pose(broken, { spine: [0.8, 0, 0], head: [0.8, 0, 0] }), e: 'io' }, k(0.52, { hip: [0, -0.1, 0.05], spine: [-0.55, 0, 0], head: [-0.6, 0, 0], handR: [-0.7, 1.35, 0.05], blade: [-0.7, 0.6, 0.3], handL: [0.7, 1.35, 0.05], palmL: [0.4, 0.6, 0.6], footL: [0.22, 0, 0.16], footR: [-0.24, 0, -0.16] }, 'snap'), k(0.8, { hip: [0, -0.1, 0.05], spine: [-0.5, 0, 0], head: [-0.5, 0, 0], handR: [-0.7, 1.32, 0.05], blade: [-0.7, 0.6, 0.3], handL: [0.7, 1.32, 0.05], palmL: [0.4, 0.6, 0.6], footL: [0.22, 0, 0.16], footR: [-0.24, 0, -0.16] }, 'lin'), k(1, {})] as Clip,
    /** Impact is at 0.4 of the execution. */
    execute: [
      k(0, {}), k(0.16, { hip: [0, -0.1, 0.02], hipRot: [0, -0.4, 0], spine: [0.1, -0.5, 0], handR: [-0.46, 1.34, -0.2], blade: [0.2, -0.25, 0.95], handL: [0.14, 1.12, 0.62], palmL: [0, 0, 1], footL: [0.14, 0, 0.36] }, 'out'),
      k(0.34, { hip: [0, -0.06, -0.02], hipRot: [0, -0.55, 0], spine: [0.02, -0.75, 0], handR: [-0.5, 1.5, -0.26], blade: [0.25, -0.36, 0.9], handL: [0.12, 1.1, 0.64], footL: [0.14, 0, 0.36] }, 'io'),
      k(0.4, { hip: [0, -0.22, 0.18], hipRot: [0.1, 0.1, 0], spine: [0.34, 0.3, 0], handR: [-0.08, 1.06, 0.52], blade: [0.03, -0.32, 0.95], handL: [0.18, 1.1, 0.56], footL: [0.14, 0, 0.42], footR: [-0.2, 0, -0.4] }, 'in'),
      k(0.62, { hip: [0, -0.24, 0.2], hipRot: [0.12, 0.12, 0], spine: [0.42, 0.34, 0], handR: [-0.07, 1.02, 0.56], blade: [0.03, -0.34, 0.94], handL: [0.18, 1.08, 0.58], footL: [0.14, 0, 0.42], footR: [-0.2, 0, -0.4] }, 'lin'),
      k(0.71, { hip: [0, -0.12, -0.02], hipRot: [0, -0.4, 0], spine: [-0.02, -0.6, 0], handR: [-0.52, 1.2, 0.0], blade: [-0.3, -0.1, 0.94], handL: [0.24, 1.1, 0.4], footL: [0.14, 0, 0.36] }, 'snap'),
      k(0.82, { spine: [0.05, -0.4, 0], handR: [-0.6, 0.92, 0.2], blade: [-0.7, -0.6, 0.3], handL: [0.26, 0.95, 0.2] }, 'out'), k(1, {}),
    ] as Clip,
    executed: [
      { u: 0, p: broken, e: 'lin' }, { u: 0.36, p: pose(broken, { spine: [0.1, 0, 0], head: [-0.2, 0, 0] }), e: 'io' },
      { u: 0.44, p: pose(broken, { hip: [0, -0.42, -0.1], spine: [0.3, 0, 0], head: [-0.6, 0.1, 0], handR: [-0.5, 0.8, 0.35], blade: [-0.6, -0.4, 0.5], handL: [0.4, 1.0, 0.42] }), e: 'snap' },
      { u: 0.66, p: pose(broken, { spine: [0.36, 0, 0], head: [0.1, 0.1, 0], handR: [-0.46, 0.5, 0.25], handL: [0.3, 0.8, 0.4] }), e: 'io' },
      { u: 0.74, p: pose(broken, { hip: [0, -0.46, 0.02], spine: [0.7, 0.1, 0.1], head: [0.6, 0, 0], handR: [-0.4, 0.3, 0.3], handL: [0.3, 0.3, 0.4] }), e: 'out' },
      { u: 1, p: pose(broken, { hip: [0, -0.5, 0], spine: [0.95, 0.25, 0.2], head: [0.8, 0, 0], handR: [-0.45, 0.16, 0.35], blade: [-0.5, 0, 0.85], handL: [0.3, 0.16, 0.45] }), e: 'in' },
    ] as Clip,
    /** Death without an execution, over 1.1 s. */
    fall: [k(0, {}), k(0.3, { hip: [0, -0.3, -0.12], hipRot: [-0.3, 0.2, 0], spine: [-0.35, 0.3, 0.1], head: [-0.3, 0, 0], handR: [-0.6, 1.0, 0], handL: [0.55, 1.1, 0.05] }, 'out'), { u: 0.75, p: lying, e: 'in' }, { u: 1, p: lying, e: 'lin' }] as Clip,
    leap: [k(0, {}), k(0.18, { hip: [0, -0.32, -0.04], spine: [0.5, 0, 0], handR: [-0.4, 0.8, -0.35], handL: [0.4, 0.8, -0.35], blade: [-0.3, -0.2, 0.7], footL: [0.12, 0, 0.12], footR: [-0.12, 0, -0.2] }), k(0.36, { hip: [0, 0, 0], spine: [0.15, 0, 0], handR: [-0.52, 1.5, 0.2], handL: [0.5, 1.55, 0.3], blade: [-0.6, 0.5, 0.4], footL: [0.12, 0.35, 0.42], footR: [-0.12, 0.12, -0.5], pitchR: 0.8 }, 'out'), k(0.66, { hip: [0, -0.02, 0], spine: [0.25, 0, 0], handR: [-0.56, 1.3, 0.1], handL: [0.54, 1.35, 0.15], blade: [-0.6, 0.4, 0.4], footL: [0.12, 0.2, 0.45], footR: [-0.12, 0.25, 0.1] }), k(0.82, { hip: [0, -0.42, 0], spine: [0.6, 0, 0], handR: [-0.46, 0.7, 0.2], handL: [0.4, 0.6, 0.35], blade: [-0.5, 0, 0.7], footL: [0.14, 0, 0.3], footR: [-0.16, 0, -0.2] }, 'out'), k(1, {})] as Clip,
    climb: [k(0, {}), k(0.18, { hip: [0, -0.1, 0.08], spine: [-0.1, 0, 0], head: [-0.5, 0, 0], handR: [-0.2, 1.86, 0.34], handL: [0.2, 1.9, 0.34], blade: [0, -0.9, -0.3], palmL: [0, 0.9, 0.3], footL: [0.12, 0, 0], footR: [-0.12, 0, 0] }), k(0.5, { hip: [0, -0.1, 0.02], spine: [0.3, 0.1, 0], head: [-0.2, 0, 0], handR: [-0.22, 1.2, 0.42], handL: [0.22, 1.25, 0.42], blade: [0, -0.9, -0.3], palmL: [0, 0.9, 0.3], footL: [0.12, 0.45, 0.25], footR: [-0.12, 0.1, 0.05] }), k(0.76, { hip: [0, -0.35, 0.05], spine: [0.7, 0, 0], handR: [-0.26, 0.5, 0.45], handL: [0.24, 0.5, 0.45], blade: [-0.4, 0, 0.8], footL: [0.13, 0, 0.32], footR: [-0.14, 0.1, -0.35], pitchR: 0.7 }), k(1, {})] as Clip,
  };
}
function pickGuard(g: Pose): PoseSpec {
  const v = (i: number) => [g[i], g[i + 1], g[i + 2]] as const;
  return { hip: v(0), hipRot: v(3), spine: v(6), handR: v(12), blade: v(15), handL: v(18), palmL: v(21), footL: v(24), footR: v(27) };
}
