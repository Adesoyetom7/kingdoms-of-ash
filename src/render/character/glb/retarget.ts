import { AnimationMixer, Matrix4, Object3D, Quaternion, Vector3, type AnimationClip } from 'three';
import { BONES, BONE_INDEX, forward, newRig, type Dim, type Rig } from '../skeleton';
import { readRest } from './rest';

/**
 * An animation freed from the skeleton it was made on. Every frame stores the anatomical orientation of our 17 main
 * joints plus the hips, measured in hip heights, so it can play on a body of any size next to the built-in motion.
 */
export interface CanonClip { name: string; duration: number; fps: number; frames: number; rot: Float32Array; hip: Float32Array; /** Ground covered per second, in hip heights. */ speed: number }

const N = BONES.length, q = new Quaternion(), r = new Quaternion(), v = new Vector3(), m = new Matrix4();

/**
 * Bakes an outside clip into that form.
 * @param root the imported scene, still in its rest pose. Mixamo FBX, Quaternius GLB and our own exports all work.
 */
export function retarget(clip: AnimationClip, root: Object3D, opts: { fps?: number; inPlace?: boolean } = {}): CanonClip {
  const fps = opts.fps ?? 30, frames = Math.max(2, Math.round(clip.duration * fps) + 1);
  const rest = readRest(root), inv = new Matrix4(), unrest = BONES.map((b) => { const o = rest.joints.get(b)!; o.getWorldQuaternion(q); return q.clone(); });
  root.getWorldQuaternion(r); const rootRest = r.clone().invert();
  const invRest = unrest.map((u) => u.premultiply(rootRest).invert());
  const rot = new Float32Array(frames * N * 4), hip = new Float32Array(frames * 3), mixer = new AnimationMixer(root), h = rest.dim.hipY;
  const action = mixer.clipAction(clip); action.play();
  for (let f = 0; f < frames; f++) {
    mixer.setTime(Math.min(clip.duration - 1e-4, f / fps)); root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert(); root.getWorldQuaternion(r).invert();
    BONES.forEach((b, i) => {
      const o = rest.joints.get(b)!;
      o.getWorldQuaternion(q).premultiply(r).multiply(invRest[i]).multiply(rest.frame[i]).normalize();
      const k = (f * N + i) * 4;
      if (f && q.x * rot[k - N * 4] + q.y * rot[k - N * 4 + 1] + q.z * rot[k - N * 4 + 2] + q.w * rot[k - N * 4 + 3] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      rot.set([q.x, q.y, q.z, q.w], k);
    });
    v.setFromMatrixPosition(m.copy(rest.joints.get('hips')!.matrixWorld)).applyMatrix4(inv);
    hip.set([v.x / h, v.y / h, v.z / h], f * 3);
  }
  mixer.stopAllAction(); mixer.uncacheRoot(root);
  const e = (frames - 1) * 3, dx = hip[e] - hip[0], dz = hip[e + 2] - hip[2], speed = Math.hypot(dx, dz) / clip.duration;
  // The simulation owns where a character stands, so travel is taken out and only the sway stays.
  if (opts.inPlace !== false) for (let f = 0; f < frames; f++) { const u = f / (frames - 1); hip[f * 3] -= hip[0] * (f ? 1 : 0) + dx * u; hip[f * 3 + 2] -= hip[2] * (f ? 1 : 0) + dz * u; }
  if (opts.inPlace !== false) { hip[0] = 0; hip[2] = 0; }
  return { name: clip.name, duration: clip.duration, fps, frames, rot, hip, speed };
}

const a = new Quaternion(), b = new Quaternion();
/** Poses `out` from a clip at time `t`, on a body with the given measurements. */
export function playClip(out: Rig, c: CanonClip, t: number, dim: Dim, loop = false): Rig {
  let f = (loop ? ((t % c.duration) + c.duration) % c.duration : Math.min(Math.max(t, 0), c.duration)) * c.fps;
  f = Math.min(f, c.frames - 1.001); const i = Math.floor(f), w = f - i;
  for (let k = 0; k < N; k++) { const o = (i * N + k) * 4; out.quat[k].slerpQuaternions(a.fromArray(c.rot, o), b.fromArray(c.rot, o + N * 4), w); }
  const o = i * 3, H = out.pos[BONE_INDEX.hips];
  H.set(c.hip[o] + (c.hip[o + 3] - c.hip[o]) * w, c.hip[o + 1] + (c.hip[o + 4] - c.hip[o + 1]) * w, c.hip[o + 2] + (c.hip[o + 5] - c.hip[o + 2]) * w).multiplyScalar(dim.hipY);
  return forward(out, dim);
}

/** Blends two whole-body poses joint by joint. Limbs keep their length because positions are rebuilt afterwards. */
export function blendRigs(out: Rig, from: Rig, to: Rig, w: number, dim: Dim): Rig {
  out.pos[0].lerpVectors(from.pos[0], to.pos[0], w);
  for (let k = 0; k < N; k++) out.quat[k].slerpQuaternions(from.quat[k], to.quat[k], w);
  return forward(out, dim);
}
export const copyRig = (out: Rig, from: Rig) => { for (let k = 0; k < N; k++) { out.pos[k].copy(from.pos[k]); out.quat[k].copy(from.quat[k]); } return out; };
export const rigs = { newRig };
