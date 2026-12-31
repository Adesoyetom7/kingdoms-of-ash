/**
 * A pose is a flat list of numbers: hip offset, torso bends, and where the hands, blade and feet should be.
 * The skeleton solver turns it into bones with two-bone IK. Authoring targets instead of joint angles keeps
 * clips short and lets one clip serve bodies of any size.
 * Character space: +Z forward, +Y up, +X the character's LEFT.
 */
export type V3 = readonly [number, number, number];

const LAYOUT = {
  hip: 3, hipRot: 3, spine: 3, head: 3, handR: 3, blade: 3, handL: 3, palmL: 3, footL: 3, footR: 3,
  gripL: 1, pitchL: 1, pitchR: 1, spin: 1, tumble: 1, elbowOut: 1,
} as const;
export type Channel = keyof typeof LAYOUT;
export const CH = {} as Record<Channel, number>;
let size = 0;
for (const k of Object.keys(LAYOUT) as Channel[]) { CH[k] = size; size += LAYOUT[k]; }
export const POSE_SIZE = size;
export type Pose = Float32Array;

export type PoseSpec = Partial<{ [K in Channel]: (typeof LAYOUT)[K] extends 3 ? V3 : number }>;
export const newPose = (): Pose => new Float32Array(POSE_SIZE);
export function pose(from: Pose | null, spec: PoseSpec): Pose {
  const p = newPose();
  if (from) p.set(from);
  for (const k of Object.keys(spec) as Channel[]) {
    const v = spec[k]!;
    if (typeof v === 'number') p[CH[k]] = v; else p.set(v, CH[k]);
  }
  return p;
}
export function mix(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

const EASE = {
  lin: (t: number) => t,
  io: (t: number) => t * t * (3 - 2 * t),
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) * (1 - t),
  snap: (t: number) => 1 - (1 - t) ** 4,
};
export interface Key { u: number; p: Pose; e: keyof typeof EASE }
export type Clip = Key[];

export function sample(out: Pose, clip: Clip, u: number): Pose {
  if (u <= clip[0].u) { out.set(clip[0].p); return out; }
  for (let i = 1; i < clip.length; i++) {
    if (u <= clip[i].u) {
      const a = clip[i - 1], b = clip[i];
      return mix(out, a.p, b.p, EASE[b.e]((u - a.u) / (b.u - a.u)));
    }
  }
  out.set(clip[clip.length - 1].p);
  return out;
}
/** Attack clips are keyed 0..1 windup, 1..2 active, 2..3 recovery, whatever the real durations are. */
export function attackPhase(t: number, windup: number, active: number, recovery: number) {
  if (t < windup) return t / windup;
  if (t < windup + active) return 1 + (t - windup) / active;
  return 2 + Math.min(1, (t - windup - active) / recovery);
}
