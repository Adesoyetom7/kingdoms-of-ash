import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

/** The three cloth chains in Ade's skeleton. No clip animates them, so they are moved here: back, right side, left side. */
const CHAINS = [['Bone_014', 'Bone_013', 'Bone_012', 'Bone_011'], ['Bone_018', 'Bone_017', 'Bone_016', 'Bone_015'], ['Bone_022', 'Bone_021', 'Bone_020', 'Bone_019']];
const LEGS: [string, string, number, number][] = [['LeftUpLeg', 'LeftLeg', 0.115, 0.085], ['RightUpLeg', 'RightLeg', 0.115, 0.085], ['LeftLeg', 'LeftFoot', 0.085, 0.06], ['RightLeg', 'RightFoot', 0.085, 0.06]];
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), q = new Quaternion(), r = new Quaternion(), m = new Matrix4();

interface Link { bone: Object3D; rest: Quaternion; at: Vector3; len: number; p: Vector3; v: Vector3 }
/** Springs that let the coat hang, lag and swing, and keep it outside the legs. */
export class Skirt {
  private chains: { root: Object3D; links: Link[] }[] = []; private legs: { a: Object3D; b: Object3D; r0: number; r1: number }[] = []; private started = false;
  constructor(body: Object3D) {
    for (const names of CHAINS) {
      const bones = names.map((n) => body.getObjectByName(n)); if (bones.some((o) => !o)) continue;
      this.chains.push({ root: bones[0]!.parent!, links: bones.map((o, i) => ({ bone: o!, rest: o!.quaternion.clone(), at: o!.position.clone(), len: (bones[i + 1] ?? o!).position.length(), p: new Vector3(), v: new Vector3() })) });
    }
    for (const [n, o, r0, r1] of LEGS) this.legs.push({ a: body.getObjectByName(`mixamorig${n}`)!, b: body.getObjectByName(`mixamorig${o}`)!, r0, r1 });
  }
  reset() { this.started = false; }

  update(dt: number, wind: Vector3) {
    // Large steps are cut up so the springs stay calm on slow machines.
    const n = dt > 0 ? Math.min(4, Math.ceil(dt * 90)) : 0, h = n ? Math.min(dt, 0.066) / n : 0;
    for (const ch of this.chains) {
      const R = ch.root.matrixWorld, scale = R.getMaxScaleOnAxis();
      // Where each link would point if the coat were stiff.
      m.copy(R); const goals: Vector3[] = [], heads: Vector3[] = [];
      const stiff = (i: number) => { const l = ch.links[i]; a.copy(l.at).applyMatrix4(m); heads.push(a.clone()); m.multiply(new Matrix4().compose(l.at, l.rest, ONE)); goals.push(b.set(0, l.len, 0).applyMatrix4(m).clone()); };
      for (let i = 0; i < ch.links.length; i++) stiff(i);
      if (!this.started || goals[0].distanceTo(ch.links[0].p) > 1.2) for (let i = 0; i < goals.length; i++) { ch.links[i].p.copy(goals[i]); ch.links[i].v.set(0, 0, 0); }
      for (let s = 0; s < n; s++) {
        let head = heads[0];
        for (let i = 0; i < ch.links.length; i++) {
          const l = ch.links[i], old = a.copy(l.p), k = [240, 90, 46, 34][i];
          // The goal follows the link above, so a bend travels down the cloth instead of shearing it.
          c.subVectors(goals[i], heads[i]).add(head);
          l.v.addScaledVector(c.sub(l.p), k * h); l.v.y -= 5 * h; l.v.x += wind.x * 0.5 * h * (1 + Math.sin(wind.y * 1.3 + i)); l.v.z += wind.z * 0.5 * h * (1 + Math.sin(wind.y * 1.7 + i));
          l.v.multiplyScalar(Math.exp(-7.5 * h)); l.p.addScaledVector(l.v, h);
          for (const g of this.legs) this.pushOut(l.p, g, scale);
          l.p.sub(head).setLength(l.len * scale).add(head);
          l.v.copy(l.p).sub(old).divideScalar(h).clampLength(0, 9); head = l.p;
        }
      }
      // Turn each bone to face its point, starting from the pose the coat was modelled in.
      R.decompose(d, r, c); let head = heads[0];
      ch.links.forEach((l) => {
        const base = q.copy(r).multiply(l.rest); a.set(0, 1, 0).applyQuaternion(base); b.subVectors(l.p, head).normalize();
        const world = new Quaternion().setFromUnitVectors(a, b).multiply(base); l.bone.quaternion.copy(r.invert().multiply(world)); r.copy(world); head = l.p;
      });
    }
    this.started = true;
  }
  private pushOut(p: Vector3, g: { a: Object3D; b: Object3D; r0: number; r1: number }, scale: number) {
    const A = c.setFromMatrixPosition(g.a.matrixWorld), B = d.setFromMatrixPosition(g.b.matrixWorld).sub(A), t = Math.max(0, Math.min(1, b.subVectors(p, A).dot(B) / B.lengthSq())), R = (g.r0 + (g.r1 - g.r0) * t) * scale;
    b.subVectors(p, A.addScaledVector(B, t)); const L = b.length(); if (L < R && L > 1e-5) p.addScaledVector(b, (R - L) / L);
  }
}
const ONE = new Vector3(1, 1, 1);
