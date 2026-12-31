import { Quaternion, Vector3, type Object3D } from 'three';

const A = new Vector3(), B = new Vector3(), C = new Vector3(), T = new Vector3(), D = new Vector3(), P = new Vector3(), N = new Vector3(), u = new Vector3(), v = new Vector3();
const q = new Quaternion(), p = new Quaternion(), e = new Quaternion();

/** Turns a bone in the world, whatever it hangs from. */
export function turnInWorld(o: Object3D, by: Quaternion) { o.getWorldQuaternion(q).premultiply(by); o.parent!.getWorldQuaternion(p).invert(); o.quaternion.copy(p.multiply(q)); o.updateMatrixWorld(true); }
const setWorld = (o: Object3D, w: Quaternion) => { o.parent!.getWorldQuaternion(p).invert(); o.quaternion.copy(p.multiply(w)); o.updateMatrixWorld(true); };

/** Bends a hip-knee-ankle or shoulder-elbow-wrist chain to a point. Keeps the direction the joint already bends, and the end's own turn. */
export function reach(root: Object3D, mid: Object3D, end: Object3D, to: Vector3, pole?: Vector3) {
  A.setFromMatrixPosition(root.matrixWorld); B.setFromMatrixPosition(mid.matrixWorld); C.setFromMatrixPosition(end.matrixWorld); T.copy(to);
  if (T.distanceToSquared(C) < 1e-8) return;
  end.getWorldQuaternion(e); const keep = e.clone(), la = A.distanceTo(B), lb = B.distanceTo(C);
  D.subVectors(T, A); const d = Math.max(Math.abs(la - lb) + 0.02, Math.min((la + lb) * 0.998, D.length())); D.normalize();
  if (pole) P.copy(pole); else { u.subVectors(C, A).normalize(); P.subVectors(B, A).addScaledVector(u, -u.dot(v.subVectors(B, A))); }
  P.addScaledVector(D, -P.dot(D)); if (P.lengthSq() < 1e-8) P.set(D.z, 0, -D.x); P.normalize();
  const cos = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d)));
  N.copy(A).addScaledVector(D, la * cos).addScaledVector(P, la * Math.sqrt(1 - cos * cos));
  const w = new Quaternion().setFromUnitVectors(u.subVectors(B, A).normalize(), v.subVectors(N, A).normalize()); turnInWorld(root, w);
  B.setFromMatrixPosition(mid.matrixWorld); C.setFromMatrixPosition(end.matrixWorld); T.copy(A).addScaledVector(D, d);
  turnInWorld(mid, w.setFromUnitVectors(u.subVectors(C, B).normalize(), v.subVectors(T, B).normalize()));
  setWorld(end, keep);
}
