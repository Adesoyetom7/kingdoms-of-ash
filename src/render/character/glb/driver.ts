import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { BONES, BONE_INDEX, type BoneName, type Rig } from '../skeleton';
import { jointOf, type Joint } from './boneMap';
import type { Rest } from './rest';

/**
 * Moves an imported skeleton with our solved rig. For each main joint we know where it stood and how it was turned at
 * rest, so the change since then can be applied to whatever bones hang from it. The in-between bones that games usually
 * skip are worked out here: collarbones, forearm roll, untwisted upper limbs, curled fingers, bending toes, swinging hair.
 */
const D = BONES.length;
const m = new Matrix4(), q = new Quaternion(), r = new Quaternion(), s = new Quaternion(), a = new Vector3(), b = new Vector3(), c = new Vector3(), one = new Vector3(1, 1, 1), I = new Quaternion();
const chain = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];

interface Slot { bone: Object3D; rest: Matrix4; joint: Joint; at: Vector3 }
interface Finger { joints: { slot: Slot; axis: Vector3; curl: number }[]; hand: BoneName; thumb: boolean }

/** How a hand closes: joint angles for a fist around a grip, knuckle first. */
const FIST = [1.05, 1.35, 0.75], THUMB = [0.35, 0.55, 0.65], EASY = [0.22, 0.4, 0.25];

export class Driver {
  /** Where a held object sits, in the hand's frame. */
  readonly grip: Record<'L' | 'R', Vector3> = { L: new Vector3(), R: new Vector3() };
  private inv: Quaternion[]; private turn = BONES.map(() => new Quaternion());
  private direct: { slot: Slot; d: number }[] = []; private extra = new Map<Joint, Slot[]>();
  private fingers: Finger[] = [];
  private hair: { slots: Slot[][]; at: Vector3[]; len: number[]; p: Vector3[]; v: Vector3[] } | null = null;
  private started = false;

  constructor(root: Object3D, private rest: Rest) {
    this.inv = rest.frame.map((f) => f.clone().invert());
    root.updateMatrixWorld(true);
    const base = new Matrix4().copy(root.matrixWorld).invert(), bones: Object3D[] = [];
    root.traverse((o) => { if ((o as { isBone?: boolean }).isBone) bones.push(o); });
    const slots = bones.map((bone): Slot => {
      let o: Object3D | null = bone, j: Joint | undefined;
      while (o && !j) { j = jointOf(o.name); o = o.parent; }
      const own = new Matrix4().multiplyMatrices(base, bone.matrixWorld);
      return { bone, joint: j ?? 'hips', rest: own, at: new Vector3().setFromMatrixPosition(own).multiplyScalar(rest.unit) };
    });
    // Imported rigs may be nested in any way. We place every bone ourselves, so flatten the tree under the root.
    for (const sl of slots) { root.add(sl.bone); sl.rest.decompose(sl.bone.position, sl.bone.quaternion, sl.bone.scale); sl.bone.updateMatrix(); }
    for (const sl of slots) {
      const d = BONES.indexOf(sl.joint as BoneName);
      if (d >= 0) this.direct.push({ slot: sl, d }); else { const l = this.extra.get(sl.joint) ?? []; l.push(sl); this.extra.set(sl.joint, l); }
    }
    for (const S of ['L', 'R'] as const) this.readHand(S);
    const hs = [1, 2, 3, 4].map((i) => this.extra.get(`hair${i}` as Joint)).filter((x): x is Slot[] => !!x);
    if (hs.length > 1) {
      const at = hs.map((h) => h[0].at.clone()); at.push(at[at.length - 1].clone().multiplyScalar(2).sub(at[at.length - 2]));
      this.hair = { slots: hs, at, len: at.slice(1).map((x, i) => x.distanceTo(at[i])), p: at.map((x) => x.clone()), v: at.map(() => new Vector3()) };
    }
  }

  private readHand(S: 'L' | 'R') {
    const { at, frame } = this.rest, h = BONE_INDEX[`hand${S}`], wrist = at.get(`hand${S}`)!, side = S === 'R' ? 1 : -1;
    const palm = new Vector3(side, 0, 0).applyQuaternion(frame[h]), knuckles = new Vector3(); let n = 0;
    for (const f of [2, 3, 4, 5] as const) { const k = at.get(`finger${f}a${S}`); if (k) { knuckles.add(k); n++; } }
    if (n) {
      knuckles.divideScalar(n); this.grip[S].copy(knuckles).sub(wrist).multiplyScalar(0.93).addScaledVector(palm, 0.03).applyQuaternion(this.inv[h]);
    } else this.grip[S].set(0, -0.08, 0);
    for (const f of [1, 2, 3, 4, 5] as const) {
      const js = (['a', 'b', 'c'] as const).map((p) => this.extra.get(`finger${f}${p}${S}`)?.[0]).filter((x): x is Slot => !!x);
      if (js.length < 2) continue;
      this.fingers.push({ hand: `hand${S}`, thumb: f === 1, joints: js.map((slot, i) => {
        const dir = i < js.length - 1 ? new Vector3().subVectors(js[i + 1].at, slot.at) : new Vector3().subVectors(slot.at, js[i - 1].at);
        // Fingers fold toward the palm; the thumb folds across it.
        const to = f === 1 ? palm.clone().multiplyScalar(0.55).add(new Vector3().subVectors(wrist, js[0].at).normalize().multiplyScalar(-0.2)).add(new Vector3(0, 0, -1).applyQuaternion(frame[h])) : palm;
        return { slot, axis: new Vector3().crossVectors(dir, to).normalize(), curl: 0 };
      }) });
    }
  }

  private place(sl: Slot, turn: Quaternion, from: Vector3, to: Vector3) {
    // Rotate about the joint's resting place, then carry it to where the solver put the joint.
    m.copy(sl.rest); const u = this.rest.unit; a.setFromMatrixPosition(m).multiplyScalar(u).sub(from).applyQuaternion(turn).add(to);
    sl.bone.quaternion.setFromRotationMatrix(m).premultiply(turn); sl.bone.position.copy(a).divideScalar(u); sl.bone.scale.copy(one);
  }

  update(rig: Rig, dt: number, grip: { L: number; R: number }, toe: { L: number; R: number }, world: Matrix4) {
    const { turn, rest } = this, { at } = rest, T = (b_: BoneName) => turn[BONE_INDEX[b_]], P = (b_: BoneName) => rig.pos[BONE_INDEX[b_]];
    for (let i = 0; i < D; i++) turn[i].copy(rig.quat[i]).multiply(this.inv[i]);
    for (const { slot, d } of this.direct) this.place(slot, turn[d], at.get(BONES[d])!, rig.pos[d]);
    const extra = (j: Joint, t: Quaternion, from: Vector3, to: Vector3) => { const l = this.extra.get(j); if (l) for (const sl of l) this.place(sl, t, from, to); };
    const swing = (out: Quaternion, base: Quaternion, limb: BoneName) => {
      // The part of a limb's turn that changes its direction, without the roll. Keeps shoulders and hips from wringing.
      const d = BONE_INDEX[limb]; a.set(0, -1, 0).applyQuaternion(rest.frame[d]).applyQuaternion(base); b.set(0, -1, 0).applyQuaternion(rig.quat[d]);
      return out.setFromUnitVectors(a.normalize(), b.normalize()).multiply(base);
    };
    for (const S of ['L', 'R'] as const) {
      const arm = `arm${S}` as BoneName, fore = `fore${S}` as BoneName, hand = `hand${S}` as BoneName, leg = `leg${S}` as BoneName, foot = `foot${S}` as BoneName;
      const cl = at.get(`clav${S}`);
      if (cl) {
        const to = c.copy(cl).sub(at.get('chest')!).applyQuaternion(T('chest')).add(P('chest'));
        a.copy(at.get(arm)!).sub(cl).applyQuaternion(T('chest')).normalize(); b.copy(P(arm)).sub(to).normalize();
        extra(`clav${S}`, q.setFromUnitVectors(a, b).multiply(T('chest')), cl, to.clone());
      }
      swing(q, T('chest'), arm); q.slerp(T(arm), 0.25); extra(`armUp${S}`, q, at.get(arm)!, P(arm));
      swing(q, T('hips'), leg); q.slerp(T(leg), 0.25); extra(`legUp${S}`, q, at.get(leg)!, P(leg));
      // Forearm roll: half of the hand's roll about the forearm happens before the wrist.
      r.copy(T(fore)).invert().premultiply(T(hand)); const ax = b.subVectors(P(hand), P(fore)).normalize(), k = r.x * ax.x + r.y * ax.y + r.z * ax.z;
      s.set(ax.x * k, ax.y * k, ax.z * k, r.w); if (s.lengthSq() < 1e-6) s.identity(); else s.normalize(); if (s.w < 0) s.set(-s.x, -s.y, -s.z, -s.w);
      q.slerpQuaternions(I, s, 0.55).multiply(T(fore));
      const tw = at.get(`foreTw${S}`); if (tw) extra(`foreTw${S}`, q, at.get(fore)!, P(fore));
      const te = at.get(`toe${S}`);
      if (te) { c.copy(te).sub(at.get(foot)!).applyQuaternion(T(foot)).add(P(foot)); a.set(1, 0, 0).applyQuaternion(rig.quat[BONE_INDEX[foot]]); q.setFromAxisAngle(a, -Math.max(0, Math.min(0.9, toe[S]))).multiply(T(foot)); extra(`toe${S}`, q, te, b.copy(c)); }
    }
    for (const f of this.fingers) {
      const S = f.hand.endsWith('L') ? 'L' : 'R', g = grip[S], base = T(f.hand);
      q.copy(base); c.copy(P(f.hand)); let prev = at.get(f.hand)!;
      f.joints.forEach((j, i) => {
        const goal = (f.thumb ? THUMB : FIST)[i] * g + (f.thumb ? 0.12 : EASY[i]) * (1 - g); j.curl += (goal - j.curl) * (dt > 0 ? 1 - Math.exp(-16 * dt) : 1);
        a.copy(j.slot.at).sub(prev).applyQuaternion(q); c.add(a);
        q.multiply(r.setFromAxisAngle(j.axis, j.curl)); prev = j.slot.at;
        this.place(j.slot, q, j.slot.at, b.copy(c));
      });
    }
    this.swingHair(rig, dt, world);
  }

  private swingHair(rig: Rig, dt: number, world: Matrix4) {
    const h = this.hair; if (!h) return;
    const H = BONE_INDEX.head, t = this.turn[H], from = this.rest.at.get('head')!, sc = world.getMaxScaleOnAxis(), n = h.at.length;
    const goal = (i: number, o: Vector3) => o.copy(h.at[i]).sub(from).applyQuaternion(t).add(rig.pos[H]).applyMatrix4(world);
    goal(0, h.p[0]);
    if (!this.started || goal(1, a).distanceTo(h.p[1]) > 0.8) { for (let i = 1; i < n; i++) { goal(i, h.p[i]); h.v[i].set(0, 0, 0); } this.started = true; }
    const step = Math.min(dt, 1 / 40), C = BONE_INDEX.chest;
    const back = chain[4].set(0, 0, -1).applyQuaternion(rig.quat[C]).transformDirection(world), mid = chain[3].copy(rig.pos[C]).applyMatrix4(world);
    if (step > 1e-4) for (let i = 1; i < n; i++) {
      const p = h.p[i], old = a.copy(p); goal(i, b); const stiff = i === 1 ? 260 : i === 2 ? 90 : 42;
      h.v[i].addScaledVector(b.sub(p), stiff * step); h.v[i].y -= 3.5 * step; h.v[i].multiplyScalar(Math.exp(-6.5 * step));
      p.addScaledVector(h.v[i], step);
      p.sub(h.p[i - 1]).setLength(h.len[i - 1] * sc).add(h.p[i - 1]);
      // Locs rest on the scarf and shoulder blades instead of passing through them.
      const d = c.copy(p).sub(mid).dot(back), low = (0.145 + (i === 1 ? 0.01 : 0)) * sc; if (d < low && p.y < mid.y + 0.36 * sc) p.addScaledVector(back, low - d);
      h.v[i].copy(p).sub(old).divideScalar(step).clampLength(0, 7);
    }
    const inv = m.copy(world).invert(), loc = h.p.map((p, i) => chain2[i].copy(p).applyMatrix4(inv));
    h.slots.forEach((sl, i) => {
      a.subVectors(h.at[i + 1], h.at[i]).applyQuaternion(t).normalize(); b.subVectors(loc[i + 1], loc[i]).normalize();
      q.setFromUnitVectors(a, b).multiply(t); for (const x of sl) this.place(x, q, h.at[i], c.copy(loc[i]));
    });
  }
  resetHair() { this.started = false; }
}
const chain2 = Array.from({ length: 8 }, () => new Vector3());
