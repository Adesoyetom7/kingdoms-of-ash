import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { aim, BONES, BONE_INDEX, limb, type BoneName, type Dim } from '../skeleton';
import { mapSkeleton, missing, type Joint } from './boneMap';

/**
 * Reads a rig in its rest pose, whatever that pose is, and works out the anatomical frame of every main joint: which
 * way a limb points, which way it bends, which way a fist would hold a blade. T-poses, A-poses and odd local axes all
 * reduce to the same frames, which is what lets one solver and one animation library serve every model.
 */
export interface Rest {
  joints: Map<Joint, Object3D>;
  at: Map<Joint, Vector3>;
  frame: Quaternion[];
  dim: Dim;
  /** Metres per unit of the source file, chosen so the figure stands `height` tall. */
  unit: number;
}

const sub = (a: Vector3, b: Vector3) => new Vector3().subVectors(a, b);

export function readRest(root: Object3D, unit = 1): Rest {
  root.updateMatrixWorld(true);
  const inv = new Matrix4().copy(root.matrixWorld).invert(), joints = mapSkeleton(root), gone = missing(joints);
  if (gone.length) throw new Error(`This rig has no bone we recognise for: ${gone.join(', ')}. Add its names to boneMap.ts.`);
  const at = new Map<Joint, Vector3>();
  for (const [j, o] of joints) at.set(j, new Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv).multiplyScalar(unit));
  const P = (j: Joint) => at.get(j)!, frame = BONES.map(() => new Quaternion()), F = (b: BoneName) => frame[BONE_INDEX[b]];
  for (const S of ['L', 'R'] as const) {
    const sh = P(`arm${S}`), el = P(`fore${S}`), wr = P(`hand${S}`), up = sub(el, sh), lo = sub(wr, el);
    // Which way does the elbow point? Trust a visible bend; a straight arm bends forward.
    const along = sub(wr, sh), bend = sub(el, sh); bend.addScaledVector(along, -bend.dot(along) / along.lengthSq());
    const front = bend.length() > 0.012 ? bend.negate() : new Vector3(0, 0, 1);
    limb(F(`arm${S}`), up, front);
    limb(F(`fore${S}`), lo, bend.length() > 0.012 ? up : front);
    const i = at.get(`finger2a${S}`), l = at.get(`finger5a${S}`) ?? at.get(`finger4a${S}`);
    const thumb = i && l ? sub(i, l) : new Vector3(0, 0, 1);
    aim(F(`hand${S}`), thumb, lo.clone().negate());
    const hip = P(`leg${S}`), kn = P(`shin${S}`), an = P(`foot${S}`), ahead = new Vector3(0, 0, 1);
    limb(F(`leg${S}`), sub(kn, hip), ahead); limb(F(`shin${S}`), sub(an, kn), ahead);
    const toe = at.get(`toe${S}`), d = toe ? sub(toe, an) : ahead;
    F(`foot${S}`).setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(d.x, d.z));
  }
  const hips = P('hips'), chest = P('chest'), neck = P('neck'), len = (a: Joint, b: Joint) => sub(P(a), P(b)).length();
  const v = (a: Vector3) => [0, a.y, a.z] as const, s = sub(P('armL'), chest), leg = sub(P('legL'), hips);
  const dim: Dim = {
    hipY: hips.y, spine: Math.max(0.01, P('spine').y - hips.y), chest: v(sub(chest, hips)), neck: v(sub(neck, chest)), head: v(sub(P('head'), neck)),
    shoulder: [s.x, s.y, s.z], arm: len('armL', 'foreL'), fore: len('foreL', 'handL'), legX: leg.x, legDrop: -leg.y, legZ: leg.z, leg: len('legL', 'shinL'), shin: len('shinL', 'footL'), ankle: P('footL').y, shrug: 0.05,
  };
  return { joints, at, frame, dim, unit };
}
