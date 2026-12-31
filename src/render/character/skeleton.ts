import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CH, pose, type Pose } from './pose';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
export type BoneName = (typeof BONES)[number];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

/** Proportions in metres for a 1.8 m figure. Larger enemies scale the whole rig. */
export const DIM = { hipY: 0.96, spine: 0.13, chest: 0.27, neck: 0.29, head: 0.09, shoulderX: 0.185, shoulderY: 0.225, arm: 0.29, fore: 0.27, legX: 0.095, legDrop: 0.03, leg: 0.44, shin: 0.43, ankle: 0.075 };

export interface Rig { pos: Vector3[]; quat: Quaternion[] }
export const newRig = (): Rig => ({ pos: BONES.map(() => new Vector3()), quat: BONES.map(() => new Quaternion()) });

const e = new Euler(), m = new Matrix4();
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), D = new Vector3(), P = new Vector3(), T = new Vector3();
const hipQ = new Quaternion(), spineQ = new Quaternion(), chestQ = new Quaternion(), headQ = new Quaternion(), half = new Quaternion(), rootQ = new Quaternion(), pre = new Quaternion();
const fwd = new Vector3(), pole = new Vector3(), pivot = new Vector3(), knee = new Vector3(), elbow = new Vector3(), chestDelta = new Vector3(), foreDir = new Vector3();
const IDENT = new Quaternion();

/** Orientation whose -Y runs along `dir` and whose Z leans toward `hint`. */
function limb(out: Quaternion, dir: Vector3, hint: Vector3) {
  Y.copy(dir).negate().normalize();
  Z.copy(hint).addScaledVector(Y, -hint.dot(Y));
  if (Z.lengthSq() < 1e-5) Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
  if (Z.lengthSq() < 1e-5) Z.set(1, 0, 0);
  Z.normalize(); X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(m.makeBasis(X, Y, Z));
}
/** Orientation whose Z runs along `dir`, with Y as close as possible to `up`. Used for hands holding blades. */
function aim(out: Quaternion, dir: Vector3, up: Vector3) {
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

export function solve(rig: Rig, p: Pose): Rig {
  const { pos, quat } = rig, B = BONE_INDEX;
  const v = (c: number, out: Vector3) => out.set(p[c], p[c + 1], p[c + 2]);

  const hips = v(CH.hip, pos[B.hips]); hips.y += DIM.hipY;
  hipQ.setFromEuler(e.set(p[CH.hipRot], p[CH.hipRot + 1], p[CH.hipRot + 2], 'YXZ'));
  half.setFromEuler(e.set(p[CH.spine] * 0.5, p[CH.spine + 1] * 0.5, p[CH.spine + 2] * 0.5, 'YXZ'));
  spineQ.copy(hipQ).multiply(half); chestQ.copy(spineQ).multiply(half);
  quat[B.hips].copy(hipQ); quat[B.spine].copy(spineQ); quat[B.chest].copy(chestQ);
  pos[B.spine].set(0, DIM.spine * 0.4, 0).applyQuaternion(hipQ).add(hips);
  const chest = pos[B.chest].set(0, DIM.chest, 0).applyQuaternion(spineQ).add(hips);
  const neck = pos[B.neck].set(0, DIM.neck, -0.015).applyQuaternion(chestQ).add(chest);
  // The head stays mostly level and forward so the eyes hold the target through a swing.
  half.setFromEuler(e.set(p[CH.head], p[CH.head + 1], p[CH.head + 2], 'YXZ'));
  headQ.slerpQuaternions(IDENT, chestQ, 0.3).multiply(half);
  quat[B.neck].slerpQuaternions(chestQ, headQ, 0.5); quat[B.head].copy(headQ);
  pos[B.head].set(0, DIM.head, 0.012).applyQuaternion(quat[B.neck]).add(neck);

  chestDelta.set(chest.x, chest.y - (DIM.hipY + DIM.chest), chest.z).multiplyScalar(0.8);
  // Hands: targets ride along with the chest so breathing and lunges carry them.
  const bladeDir = v(CH.blade, fwd).normalize();
  const hr = v(CH.handR, pos[B.handR]).add(chestDelta);
  const sr = pos[B.armR].set(-DIM.shoulderX, DIM.shoulderY, 0).applyQuaternion(chestQ).add(chest);
  const out = p[CH.elbowOut];
  pole.set(-0.35 - out * 0.7, -0.8, -0.55).applyQuaternion(half.slerpQuaternions(IDENT, chestQ, 0.6));
  twoBone(elbow, sr, hr, DIM.arm, DIM.fore, pole);
  pos[B.foreR].copy(elbow);
  limb(quat[B.armR], T.subVectors(elbow, sr), pole.negate());
  foreDir.subVectors(hr, elbow);
  limb(quat[B.foreR], foreDir, T.subVectors(elbow, sr));
  aim(quat[B.handR], bladeDir, foreDir.negate());

  const hl = v(CH.handL, pos[B.handL]).add(chestDelta), grip = p[CH.gripL];
  if (grip > 0.001) { T.copy(hr).addScaledVector(bladeDir, -0.17); T.x += 0.02; hl.lerp(T, Math.min(1, grip)); }
  const sl = pos[B.armL].set(DIM.shoulderX, DIM.shoulderY, 0).applyQuaternion(chestQ).add(chest);
  pole.set(0.35 + out * 0.7, -0.8, -0.55).applyQuaternion(half.slerpQuaternions(IDENT, chestQ, 0.6));
  twoBone(elbow, sl, hl, DIM.arm, DIM.fore, pole);
  pos[B.foreL].copy(elbow);
  limb(quat[B.armL], T.subVectors(elbow, sl), pole.negate());
  foreDir.subVectors(hl, elbow);
  limb(quat[B.foreL], foreDir, T.subVectors(elbow, sl));
  v(CH.palmL, T).normalize();
  if (grip > 0.5) T.copy(bladeDir);
  aim(quat[B.handL], T, foreDir.negate());

  for (const [leg, shin, foot, side, cf, cp] of [[B.legL, B.shinL, B.footL, 1, CH.footL, CH.pitchL], [B.legR, B.shinR, B.footR, -1, CH.footR, CH.pitchR]] as const) {
    const hip = pos[leg].set(side * DIM.legX, -DIM.legDrop, 0).applyQuaternion(hipQ).add(hips);
    const ankle = v(cf, pos[foot]);
    const pitch = p[cp];
    ankle.y += DIM.ankle + Math.max(0, Math.sin(pitch)) * 0.1; ankle.z += Math.max(0, pitch) * 0.02;
    pole.set(side * 0.22, 0.12, 1).applyQuaternion(half.slerpQuaternions(IDENT, hipQ, 0.6));
    twoBone(knee, hip, ankle, DIM.leg, DIM.shin, pole);
    pos[shin].copy(knee);
    limb(quat[leg], T.subVectors(knee, hip), pole);
    limb(quat[shin], T.subVectors(ankle, knee), pole);
    quat[foot].setFromEuler(e.set(pitch, side * 0.16 + p[CH.hipRot + 1] * 0.5, 0, 'YXZ'));
  }

  const spin = p[CH.spin], tumble = p[CH.tumble];
  if (Math.abs(spin) > 1e-4 || Math.abs(tumble) > 1e-4) {
    rootQ.setFromEuler(e.set(tumble, spin, 0, 'YXZ'));
    pivot.set(0, 0.5, 0);
    for (let i = 0; i < BONES.length; i++) {
      pos[i].sub(pivot).applyQuaternion(rootQ).add(pivot);
      quat[i].premultiply(pre.copy(rootQ));
    }
  }
  return rig;
}

/** Bind pose: arms out at 45 degrees and legs apart so the generated skin does not fuse. */
export const BIND = pose(null, {
  handR: [-0.62, 1.09, 0.02], blade: [0, 0, 1], handL: [0.62, 1.09, 0.02], palmL: [0, 0, 1], footL: [0.17, 0, 0], footR: [-0.17, 0, 0], elbowOut: 0.2,
});
export const BIND_RIG = solve(newRig(), BIND);
