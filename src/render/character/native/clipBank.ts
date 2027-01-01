import { Quaternion, Vector3, type AnimationClip, type Object3D } from 'three';
import type { Segment } from '../../../config/heroMotion';
import { rootPath } from '../../../sim/heroMotion';

export const FPS = 60;
/** A whole-body pose: one rotation per joint, in each joint's own frame, plus where the hips are. */
export class Pose {
  q: Float32Array; h = new Float32Array(3);
  constructor(readonly n: number) { this.q = new Float32Array(n * 4); }
  copy(o: Pose) { this.q.set(o.q); this.h.set(o.h); return this; }
}
interface Bank { frames: number; duration: number; q: Float32Array; hip: Float32Array; root: Float32Array; low: Float32Array; plant: Uint8Array }

const a = new Quaternion(), b = new Quaternion(), v = new Vector3(), w = new Vector3();
const LOOPS = new Set(['Idle', 'Idle_02', 'walking_2', 'Injured_Walk', 'Walking', 'Running', 'RunFast', 'Unsteady_Walk', 'Sneaky_Walk', 'Cautious_Crouch_Walk_Forward', 'Cautious_Crouch_Walk_Left', 'Walk_Forward_with_Bow_Aimed', 'CrouchLookAroundBow']);

/** Quaternion blend along the short way, written straight into an array. */
export function mix(out: Float32Array, o: number, x: number, y: number, z: number, W: number, k: number) {
  const d = out[o] * x + out[o + 1] * y + out[o + 2] * z + out[o + 3] * W, s = d < 0 ? -k : k, r = 1 - k;
  const X = out[o] * r + x * s, Y = out[o + 1] * r + y * s, Z = out[o + 2] * r + z * s, V = out[o + 3] * r + W * s, n = 1 / Math.hypot(X, Y, Z, V);
  out[o] = X * n; out[o + 1] = Y * n; out[o + 2] = Z * n; out[o + 3] = V * n;
}

/**
 * Every clip in the file, read once into plain arrays at 60 frames a second. Sampling is then a table lookup, so the
 * controller can scrub, trim, mirror and mix by its own clock instead of the mixer's. For each frame it also knows the
 * travel to leave out (the controller moves Ade, the clip must not), the height of the lowest foot, and which feet bear weight.
 */
export class ClipBank {
  readonly joints: string[]; readonly index = new Map<string, number>(); readonly clips = new Map<string, Bank>();
  private other: Int16Array; readonly restFoot: number;

  constructor(root: Object3D, clips: AnimationClip[]) {
    const bones: Object3D[] = []; root.traverse((o) => { if (o.name.startsWith('mixamorig')) bones.push(o); });
    this.joints = bones.map((o) => o.name); this.joints.forEach((n, i) => this.index.set(n, i));
    this.other = Int16Array.from(this.joints, (n) => this.index.get(n.includes('Left') ? n.replace('Left', 'Right') : n.replace('Right', 'Left')) ?? 0);
    const J = bones.length, hips = root.getObjectByName('mixamorigHips')!, keep = bones.map((o) => o.quaternion.clone()), hip0 = hips.position.clone(), toes = ['Left', 'Right'].map((s) => root.getObjectByName(`mixamorig${s}ToeBase`)!);
    root.updateMatrixWorld(true); this.restFoot = Math.min(...toes.map((t) => t.getWorldPosition(v).y));
    for (const c of clips) {
      const N = Math.max(2, Math.round(c.duration * FPS) + 1), q = new Float32Array(N * J * 4), hip = new Float32Array(N * 3), low = new Float32Array(N), plant = new Uint8Array(N), toe = new Float32Array(N * 6);
      bones.forEach((_, i) => { for (let f = 0; f < N; f++) keep[i].toArray(q, (f * J + i) * 4); });
      for (const t of c.tracks) {
        const [name, prop] = t.name.split('.'), i = this.index.get(name); if (i === undefined || (prop !== 'quaternion' && !(prop === 'position' && name === 'mixamorigHips'))) continue;
        const at = (t as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant();
        for (let f = 0; f < N; f++) { const r = at.evaluate(Math.min(c.duration, f / FPS)); if (prop === 'quaternion') for (let k = 0; k < 4; k++) q[(f * J + i) * 4 + k] = r[k]; else for (let k = 0; k < 3; k++) hip[f * 3 + k] = r[k]; }
      }
      for (let f = 0; f < N; f++) {
        bones.forEach((o, i) => o.quaternion.fromArray(q, (f * J + i) * 4)); hips.position.fromArray(hip, f * 3); hips.updateWorldMatrix(true, true);
        toes.forEach((t, s) => t.getWorldPosition(v).toArray(toe, f * 6 + s * 3)); low[f] = Math.min(toe[f * 6 + 1], toe[f * 6 + 4]) - this.restFoot;
      }
      const loop = LOOPS.has(c.name), floor = low.reduce((m, x) => Math.min(m, x), 9), travels = Math.hypot(hip[N * 3 - 3] - hip[0], hip[N * 3 - 1] - hip[2]) > 0.6; // a clip that really covers ground shows which foot stands still on it
      for (let f = 0; f < N; f++) for (let s = 0; s < 2; s++) {
        const o = f * 6 + s * 3, g = Math.min(N - 1, f + 1) * 6 + s * 3, p = Math.max(0, f - 1) * 6 + s * 3, speed = Math.hypot(toe[g] - toe[p], toe[g + 2] - toe[p + 2]) * FPS * 0.5;
        if (toe[o + 1] - this.restFoot < (loop ? floor + 0.03 : 0.06) && (speed < (travels ? 0.7 : 0.4) || (loop && !travels))) plant[f] |= 1 << s;
      }
      this.clips.set(c.name, { frames: N, duration: c.duration, q, hip, root: rootPath(hip, N, FPS, loop), low, plant });
    }
    bones.forEach((o, i) => o.quaternion.copy(keep[i])); hips.position.copy(hip0); root.updateMatrixWorld(true);
  }

  /** Writes a moment of a clip into a pose. `air` takes the clip's own height out, for moves whose height the game decides. */
  sample(name: string, time: number, out: Pose, o: { mirror?: boolean; aim?: number; air?: boolean; lift?: number; loop?: boolean } = {}): number {
    const c = this.clips.get(name) ?? this.clips.get('Idle') ?? this.clips.values().next().value!, J = this.joints.length; let f = time * FPS;
    if (o.loop) { const L = c.frames - 1; f = ((f % L) + L) % L; } else f = Math.max(0, Math.min(c.frames - 1.001, f));
    const i = Math.floor(f), k = f - i, A = i * J * 4, B = Math.min(c.frames - 1, i + 1) * J * 4, q = c.q, d = out.q;
    for (let j = 0; j < J; j++) {
      const s = o.mirror ? this.other[j] * 4 : j * 4, t = j * 4, m = o.mirror ? -1 : 1;
      d[t] = q[A + s]; d[t + 1] = q[A + s + 1] * m; d[t + 2] = q[A + s + 2] * m; d[t + 3] = q[A + s + 3];
      if (k > 1e-3) mix(d, t, q[B + s], q[B + s + 1] * m, q[B + s + 2] * m, q[B + s + 3], k);
    }
    const n = Math.min(c.frames - 1, i + 1), L = (arr: Float32Array, w_: number, e: number) => arr[i * w_ + e] * (1 - k) + arr[n * w_ + e] * k;
    let x = L(c.hip, 3, 0) - L(c.root, 2, 0), z = L(c.hip, 3, 2) - L(c.root, 2, 1); if (o.mirror) x = -x;
    if (o.aim) { const C = Math.cos(o.aim), S = Math.sin(o.aim), X = x * C + z * S; z = z * C - x * S; x = X; a.fromArray(d, 0).premultiply(b.setFromAxisAngle(w.set(0, 1, 0), o.aim)).toArray(d, 0); }
    out.h[0] = x; out.h[1] = L(c.hip, 3, 1) - (o.air ? L(c.low, 1, 0) : 0); out.h[2] = z; if (o.lift !== undefined && out.h[1] > 1) out.h[1] = 1 + (out.h[1] - 1) * o.lift;
    const p = c.plant[Math.round(f)] ?? 0; return o.mirror ? ((p & 1) << 1) | (p >> 1) : p;
  }
  has(s: Segment) { return this.clips.has(s.clip); }
}
