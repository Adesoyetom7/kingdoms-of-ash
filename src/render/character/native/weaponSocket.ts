import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { WEAPONS, type SocketSpec, type V3, type WeaponId } from '../../../config/weapons';

const x = new Vector3(), y = new Vector3(), z = new Vector3(), m = new Matrix4(), q = new Quaternion();
const plain = (s: string) => s.replace(/[^\w-]/g, ''); // the loader strips the colon from "mixamorig:RightHand"
/** A turn whose Z runs along the blade and whose Y faces out of its flat. */
const facing = (blade: Vector3, flat: Vector3, out: Quaternion) => { z.copy(blade).normalize(); x.crossVectors(flat, z).normalize(); y.crossVectors(z, x); return out.setFromRotationMatrix(m.makeBasis(x, y, z)); };

/**
 * Hangs a separate weapon from one of Ade's bones. The socket is where the hand closes: +Z along the blade, +Y out of the
 * flat. The weapon is moved inside it so its own handle lands there, whatever way up its file was made. Weapons can be
 * swapped, drawn and put away without touching the body.
 */
export class WeaponSocket {
  readonly hand = new Object3D(); readonly sheath = new Object3D();
  /** Attachment points on the blade itself. They follow the weapon wherever it goes and drive trails, sparks and hits. */
  readonly bladeBase = new Object3D(); readonly bladeTip = new Object3D();
  readonly base = new Vector3(); readonly tip = new Vector3();
  id!: WeaponId; drawn = true; private held: Object3D | null = null;
  constructor(private body: Object3D, private store: Map<WeaponId, Object3D>, private adopt: (o: Object3D) => void) {}

  equip(id: WeaponId) {
    this.held?.removeFromParent(); this.id = id; const spec = WEAPONS[id], P = spec.points, at = (a: V3) => new Vector3(...a);
    this.fit(spec.hand); this.place(this.sheath, spec.sheath);
    const o = this.store.get(id)!.clone(true), h = new Object3D(); this.adopt(o);
    // Undo the way the file was modelled: bring its handle to the socket and its blade along +Z.
    o.quaternion.copy(facing(at(P.bladeTip).sub(at(P.bladeBase)), at(P.flat), q)).invert(); o.position.copy(at(P.grip)).applyQuaternion(o.quaternion).negate();
    this.bladeBase.position.copy(at(P.bladeBase)); this.bladeTip.position.copy(at(P.bladeTip)); o.add(this.bladeBase, this.bladeTip); h.add(o);
    this.held = h; (this.drawn ? this.hand : this.sheath).add(h);
  }
  /** Bare hands: nothing in the fist and nothing on the back. */
  show(on: boolean) { if (this.held) this.held.visible = on; }
  get spec() { return WEAPONS[this.id]; }
  /** Moves the weapon between hand and back. Call it on the frame of a draw or sheathe clip where the hand meets the hilt. */
  setDrawn(on: boolean) { if (on === this.drawn || !this.held) return; this.drawn = on; (on ? this.hand : this.sheath).add(this.held); }
  /** Sets the hold in the hand. The training ground's sliders call this while the game runs. */
  fit(s: SocketSpec) { this.place(this.hand, s); }

  private place(o: Object3D, s: SocketSpec) {
    const bone = this.body.getObjectByName(plain(s.bone)); if (!bone) { console.error(`No bone called ${s.bone} to hold ${WEAPONS[this.id].name}`); return; }
    o.position.set(...s.position); facing(new Vector3(...s.blade), new Vector3(...s.flat), o.quaternion);
    if (s.turn) o.quaternion.multiply(q.setFromEuler(new Euler(...(s.turn.map((d) => (d * Math.PI) / 180) as V3))));
    o.scale.setScalar(s.scale ?? 1); bone.add(o);
  }
  /** Reads both ends of the edge in the world. */
  measure() { this.base.setFromMatrixPosition(this.bladeBase.matrixWorld); this.tip.setFromMatrixPosition(this.bladeTip.matrixWorld); }
}
