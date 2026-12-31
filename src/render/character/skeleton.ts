import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CH, pose, type Pose } from './pose';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
export type BoneName = (typeof BONES)[number];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

/** Joint layout of one body. Offsets are measured in the parent's frame while the character stands at rest. */
export interface Dim {
  hipY: number; spine: number; arm: number; fore: number; legX: number; legDrop: number; legZ: number; leg: number; shin: number; ankle: number;
  chest: V3; neck: V3; head: V3; shoulder: V3;
  /** How far the collarbone lets the shoulder ride up when the arm is raised. */
  shrug: number;
}
type V3 = readonly [number, number, number];
/** The 1.8 m figure the clips were authored on. Imported models bring their own measurements; see glb/model.ts. */
export const DIM: Dim = { hipY: 0.96, spine: 0.052, chest: [0, 0.27, 0], neck: [0, 0.29, -0.015], head: [0, 0.09, 0.012], shoulder: [0.2, 0.225, 0], arm: 0.29, fore: 0.27, legX: 0.095, legDrop: 0.03, legZ: 0, leg: 0.44, shin: 0.43, ankle: 0.075, shrug: 0 };

export interface Rig { pos: Vector3[]; quat: Quaternion[] }
export const newRig = (): Rig => ({ pos: BONES.map(() => new Vector3()), quat: BONES.map(() => new Quaternion()) });

const e = new Euler(), m = new Matrix4();
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), D = new Vector3(), P = new Vector3(), T = new Vector3();
const hipQ = new Quaternion(), spineQ = new Quaternion(), chestQ = new Quaternion(), headQ = new Quaternion(), half = new Quaternion(), rootQ = new Quaternion(), pre = new Quaternion();
const fwd = new Vector3(), pole = new Vector3(), pivot = new Vector3(), knee = new Vector3(), elbow = new Vector3(), chestDelta = new Vector3(), foreDir = new Vector3();
const IDENT = new Quaternion();

/** Orientation whose -Y runs along `dir` and whose Z leans toward `hint`. */
export function limb(out: Quaternion, dir: Vector3, hint: Vector3) {
  Y.copy(dir).negate().normalize();
  Z.copy(hint).addScaledVector(Y, -hint.dot(Y));
  if (Z.lengthSq() < 1e-5) Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
  if (Z.lengthSq() < 1e-5) Z.set(1, 0, 0);
  Z.normalize(); X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(m.makeBasis(X, Y, Z));
}
/** Orientation whose Z runs along `dir`, with Y as close as possible to `up`. Used for hands holding blades. */
export function aim(out: Quaternion, dir: Vector3, up: Vector3) {
  Z.copy(dir).normalize();
  Y.copy(up).addScaledVector(Z, -up.dot(Z));
  if (Y.lengthSq() < 1e-5) Y.set(0, 1, 0.01).addScaledVector(Z, -Z.y);
  Y.normalize(); X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(m.makeBasis(X, Y, Z));
}
/** Middle joint of a two-bone chain. Writes the (possibly shortened) end back into `end`. */
function twoBone(out: Vector3, root: Vector3, end: Vector3, l1: number, l2: number, poleDir: Vector3) {
  D.subVectors(end, root);
  const d = Math.min(Math.max(D.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.998);
  D.normalize();
  end.copy(root).addScaledVector(D, d);
  P.copy(poleDir).addScaledVector(D, -poleDir.dot(D)).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  return out.copy(root).addScaledVector(D, a).addScaledVector(P, Math.sqrt(Math.max(0, l1 * l1 - a * a)));
}

/** A raised arm carries its shoulder up and in, as a collarbone does. */
function shrug(shoulder: Vector3, hand: Vector3, dim: Dim, side: number) {
  if (!dim.shrug) return;
  const k = Math.max(0, Math.min(1, (hand.y - shoulder.y) / 0.45 + 0.25)) * dim.shrug;
  shoulder.y += k; shoulder.x -= side * k * 0.35;
}

export function solve(rig: Rig, p: Pose, dim: Dim = DIM): Rig {
  const { pos, quat } = rig, B = BONE_INDEX;
  const v = (c: number, out: Vector3) => out.set(p[c], p[c + 1], p[c + 2]);

  const hips = v(CH.hip, pos[B.hips]); hips.y += dim.hipY;
  hipQ.setFromEuler(e.set(p[CH.hipRot], p[CH.hipRot + 1], p[CH.hipRot + 2], 'YXZ'));
  half.setFromEuler(e.set(p[CH.spine] * 0.5, p[CH.spine + 1] * 0.5, p[CH.spine + 2] * 0.5, 'YXZ'));
  spineQ.copy(hipQ).multiply(half); chestQ.copy(spineQ).multiply(half);
  quat[B.hips].copy(hipQ); quat[B.spine].copy(spineQ); quat[B.chest].copy(chestQ);
  pos[B.spine].set(0, dim.spine, 0).applyQuaternion(hipQ).add(hips);
  const chest = pos[B.chest].set(...dim.chest).applyQuaternion(spineQ).add(hips);
  const neck = pos[B.neck].set(...dim.neck).applyQuaternion(chestQ).add(chest);
  // The head stays mostly level and forward so the eyes hold the target through a swing.
  half.setFromEuler(e.set(p[CH.head], p[CH.head + 1], p[CH.head + 2], 'YXZ'));
  headQ.slerpQuaternions(IDENT, chestQ, 0.3).multiply(half);
  quat[B.neck].slerpQuaternions(chestQ, headQ, 0.5); quat[B.head].copy(headQ);
  pos[B.head].set(...dim.head).applyQuaternion(quat[B.neck]).add(neck);

  chestDelta.set(chest.x, chest.y - (dim.hipY + dim.chest[1]), chest.z - dim.chest[2]).multiplyScalar(0.8);
  // Hands: targets ride along with the chest so breathing and lunges carry them.
  const bladeDir = v(CH.blade, fwd).normalize();
  const hr = v(CH.handR, pos[B.handR]).add(chestDelta);
  const sr = pos[B.armR].set(-dim.shoulder[0], dim.shoulder[1], dim.shoulder[2]).applyQuaternion(chestQ).add(chest);
  shrug(sr, hr, dim, -1);
  const out = p[CH.elbowOut];
  pole.set(-0.35 - out * 0.7, -0.8, -0.55).applyQuaternion(half.slerpQuaternions(IDENT, chestQ, 0.6));
  twoBone(elbow, sr, hr, dim.arm, dim.fore, pole);
  pos[B.foreR].copy(elbow);
  limb(quat[B.armR], T.subVectors(elbow, sr), pole.negate());
  foreDir.subVectors(hr, elbow);
  limb(quat[B.foreR], foreDir, T.subVectors(elbow, sr));
  aim(quat[B.handR], bladeDir, foreDir.negate());

  const hl = v(CH.handL, pos[B.handL]).add(chestDelta), grip = p[CH.gripL];
  if (grip > 0.001) { T.copy(hr).addScaledVector(bladeDir, -0.17); T.x += 0.02; hl.lerp(T, Math.min(1, grip)); }
  const sl = pos[B.armL].set(...dim.shoulder).applyQuaternion(chestQ).add(chest);
  shrug(sl, hl, dim, 1);
  pole.set(0.35 + out * 0.7, -0.8, -0.55).applyQuaternion(half.slerpQuaternions(IDENT, chestQ, 0.6));
  twoBone(elbow, sl, hl, dim.arm, dim.fore, pole);
  pos[B.foreL].copy(elbow);
  limb(quat[B.armL], T.subVectors(elbow, sl), pole.negate());
  foreDir.subVectors(hl, elbow);
  limb(quat[B.foreL], foreDir, T.subVectors(elbow, sl));
  v(CH.palmL, T).normalize();
  if (grip > 0.5) T.copy(bladeDir);
  aim(quat[B.handL], T, foreDir.negate());

  for (const [leg, shin, foot, side, cf, cp] of [[B.legL, B.shinL, B.footL, 1, CH.footL, CH.pitchL], [B.legR, B.shinR, B.footR, -1, CH.footR, CH.pitchR]] as const) {
    const hip = pos[leg].set(side * dim.legX, -dim.legDrop, dim.legZ).applyQuaternion(hipQ).add(hips);
    const ankle = v(cf, pos[foot]);
    const pitch = p[cp];
    ankle.y += dim.ankle + Math.max(0, Math.sin(pitch)) * 0.1; ankle.z += Math.max(0, pitch) * 0.02;
    pole.set(side * 0.22, 0.12, 1).applyQuaternion(half.slerpQuaternions(IDENT, hipQ, 0.6));
    twoBone(knee, hip, ankle, dim.leg, dim.shin, pole);
    pos[shin].copy(knee);
    limb(quat[leg], T.subVectors(knee, hip), pole);
    limb(quat[shin], T.subVectors(ankle, knee), pole);
    quat[foot].setFromEuler(e.set(pitch, side * 0.16 + p[CH.hipRot + 1] * 0.5, 0, 'YXZ'));
  }

  const spin = p[CH.spin], tumble = p[CH.tumble];
  if (Math.abs(spin) > 1e-4 || Math.abs(tumble) > 1e-4) {
    rootQ.setFromEuler(e.set(tumble, spin, 0, 'YXZ'));
    pivot.set(0, 0.42, 0);
    for (let i = 0; i < BONES.length; i++) {
      pos[i].sub(pivot).applyQuaternion(rootQ).add(pivot);
      quat[i].premultiply(pre.copy(rootQ));
    }
  }
  return rig;
}

/** Rebuilds joint positions from orientations. Used after blending two rigs, so limbs keep their length. */
export function forward(rig: Rig, dim: Dim): Rig {
  const { pos, quat } = rig, B = BONE_INDEX;
  const at = (child: number, parent: number, x: number, y: number, z: number) => pos[child].set(x, y, z).applyQuaternion(quat[parent]).add(pos[parent]);
  at(B.spine, B.hips, 0, dim.spine, 0);
  pos[B.chest].set(...dim.chest).applyQuaternion(quat[B.spine]).add(pos[B.hips]);
  at(B.neck, B.chest, ...dim.neck); at(B.head, B.neck, ...dim.head);
  const s = dim.shoulder;
  at(B.armL, B.chest, ...s); at(B.foreL, B.armL, 0, -dim.arm, 0); at(B.handL, B.foreL, 0, -dim.fore, 0);
  at(B.armR, B.chest, -s[0], s[1], s[2]); at(B.foreR, B.armR, 0, -dim.arm, 0); at(B.handR, B.foreR, 0, -dim.fore, 0);
  at(B.legL, B.hips, dim.legX, -dim.legDrop, dim.legZ); at(B.shinL, B.legL, 0, -dim.leg, 0); at(B.footL, B.shinL, 0, -dim.shin, 0);
  at(B.legR, B.hips, -dim.legX, -dim.legDrop, dim.legZ); at(B.shinR, B.legR, 0, -dim.leg, 0); at(B.footR, B.shinR, 0, -dim.shin, 0);
  return rig;
}

/** Bind pose: arms out at 45 degrees and legs apart so the generated skin does not fuse. */
export const BIND = pose(null, {
  handR: [-0.62, 1.09, 0.02], blade: [0, 0, 1], handL: [0.62, 1.09, 0.02], palmL: [0, 0, 1], footL: [0.17, 0, 0], footR: [-0.17, 0, 0], elbowOut: 0.2,
});
export const BIND_RIG = solve(newRig(), BIND);
