import { CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { STATE_CLIPS } from '../../../config/heroMotion';
import { Pose, type ClipBank } from './clipBank';

export interface ArcherModels { bow: Object3D; arrow: Object3D; quiver: Object3D }
const x = new Vector3(), y = new Vector3(), z = new Vector3(), a = new Vector3(), b = new Vector3(), m = new Matrix4(), q = new Quaternion(), UP = new Vector3(0, 1, 0);
/** Places of the quiver and of the bow when it is put away, in the upper spine's own axes: metres, and turns in radians. */
const BACK = { quiver: { at: [-0.1, 0.1, -0.19], turn: [0.06, 0.1, 0.42] }, bow: { at: [0.09, 0.06, -0.2], turn: [0.1, Math.PI, -0.5] } } as const;
const facing = (fwd: Vector3, up: Vector3, out: Quaternion) => { z.copy(fwd).normalize(); x.crossVectors(up, z).normalize(); y.crossVectors(z, x); return out.setFromRotationMatrix(m.makeBasis(x, y, z)); };

/**
 * The Hunter's Bow in the left hand or on the back, the quiver, the arrow being drawn, and a string that really bends to the fingers.
 * The modelled bow had its string fused on, so it was cut off and two thin cords between the nocks stand in for it.
 */
export class ArcherGear {
  readonly bow = new Group(); private arrow: Object3D; private quiver = new Group(); private cords: Mesh[]; private low: Object3D; private high: Object3D; private inHand = new Quaternion(); private held = false; private clumps: Object3D[];
  /** Where the arrow is on the string, for the picture of the shot. */
  readonly nock = new Vector3(); private spring = 0; private slack = 0;
  constructor(private body: Object3D, models: ArcherModels, bank: ClipBank, adopt: (o: Object3D) => void, world: Object3D) {
    const bow = models.bow.clone(true); this.arrow = models.arrow.clone(true); const qv = models.quiver.clone(true); for (const o of [bow, this.arrow, qv]) adopt(o);
    this.bow.add(bow); this.quiver.add(qv); this.low = bow.getObjectByName('nockLow')!; this.high = bow.getObjectByName('nockHigh')!; this.clumps = [0, 1, 2].map((i) => qv.getObjectByName(`arrows${i}`)!).filter(Boolean);
    const far = this.arrow.getObjectByName('far'); if (far) far.visible = false;
    const cord = new MeshStandardMaterial({ color: 0xb9a888, roughness: 0.8 }), g = new CylinderGeometry(0.0022, 0.0022, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5); this.cords = [0, 1].map(() => { const c = new Mesh(g, cord); c.frustumCulled = false; return c; }); world.add(this.arrow, ...this.cords);
    // The bow sits in the fist the way it does at full draw: along the line from the drawing hand, upright. That never changes, so it is found once.
    const p = new Pose(bank.joints.length), c = STATE_CLIPS.bowHold; bank.sample(c.clip, 0.2, p, { aim: c.aim }); const was = bank.joints.map((n) => this.body.getObjectByName(n)!.quaternion.clone()), hips = this.body.getObjectByName('mixamorigHips')!, h0 = hips.position.clone();
    bank.joints.forEach((n, i) => this.body.getObjectByName(n)!.quaternion.fromArray(p.q, i * 4)); hips.position.fromArray(p.h); this.body.updateMatrixWorld(true);
    const L = this.hand('Left'), fwd = this.fingers('Left', a).clone().sub(this.fingers('Right', b)); this.inHand.copy(L.getWorldQuaternion(q)).invert().multiply(facing(fwd, UP, new Quaternion()));
    bank.joints.forEach((n, i) => this.body.getObjectByName(n)!.quaternion.copy(was[i])); hips.position.copy(h0); this.body.updateMatrixWorld(true);
    const spine = this.body.getObjectByName('mixamorigSpine2')!; spine.add(this.quiver); const Q = BACK.quiver; this.quiver.position.set(Q.at[0], Q.at[1], Q.at[2]); this.quiver.rotation.set(Q.turn[0], Q.turn[1], Q.turn[2]); this.take(false, true);
  }
  private hand(s: 'Left' | 'Right') { return this.body.getObjectByName(`mixamorig${s}Hand`)!; }
  /** The middle of the closed fist, a little past the wrist. */
  private fingers(s: 'Left' | 'Right', out: Vector3) { return out.set(0, 0.085, s === 'Left' ? 0.022 : 0.03).applyMatrix4(this.hand(s).matrixWorld); }
  /** Moves the bow between the hand and the back. */
  private take(on: boolean, force = false) {
    if (on === this.held && !force) return; this.held = on;
    if (on) { this.hand('Left').add(this.bow); this.bow.position.set(0, 0.085, 0.022); this.bow.quaternion.copy(this.inHand); } else { const B = BACK.bow; this.body.getObjectByName('mixamorigSpine2')!.add(this.bow); this.bow.position.set(B.at[0], B.at[1], B.at[2]); this.bow.rotation.set(B.turn[0], B.turn[1], B.turn[2]); }
  }

  /** `pull` is how much of the arrow is drawn, `nocked` whether one is on the string, `left` how many are in the quiver. */
  update(o: { owned: boolean; inHand: boolean; nocked: boolean; pull: number; left: number; loosed: boolean }, dt: number) {
    this.bow.visible = this.quiver.visible = o.owned; for (const c of this.cords) c.visible = o.owned; this.arrow.visible = o.owned && o.inHand && o.nocked; if (!o.owned) return;
    this.take(o.inHand); this.clumps.forEach((c, i) => { c.visible = o.left > [0, 2, 6][i]; }); this.bow.updateWorldMatrix(true, true);
    const top = this.high.getWorldPosition(a).clone(), low = this.low.getWorldPosition(b).clone(), rest = top.clone().add(low).multiplyScalar(0.5), draw = this.fingers('Right', new Vector3());
    if (o.loosed) { this.spring = 0.09; this.slack = 0; } this.slack += dt * 95; this.spring *= Math.exp(-14 * dt);
    const on = o.nocked ? Math.min(1, o.pull * 5) : 0; this.nock.copy(rest).lerp(draw, on); if (!o.nocked && this.spring > 0.002) { z.set(0, 0, 1).applyQuaternion(this.bow.getWorldQuaternion(q)); this.nock.addScaledVector(z, Math.sin(this.slack) * this.spring); }
    [top, low].forEach((end, i) => { const c = this.cords[i], d = a.subVectors(end, this.nock), l = d.length(); c.position.copy(this.nock); c.quaternion.copy(facing(d, Math.abs(d.y) > l * 0.95 ? x.set(1, 0, 0).clone() : UP.clone(), q)); c.scale.set(1, 1, l); });
    if (this.arrow.visible) { const grip = this.fingers('Left', b); this.arrow.position.copy(draw); facing(grip.clone().sub(draw), UP.clone(), this.arrow.quaternion); }
  }
}
