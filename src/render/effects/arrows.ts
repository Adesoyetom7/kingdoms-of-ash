import { Group, Matrix4, Mesh, Object3D, Vector3, type Bone } from 'three';
import type { Simulation } from '../../sim/simulation';
import { heroModel } from '../character/native/heroModel';
import type { ActorView } from '../character/view';

const v = new Vector3(), m = new Matrix4(), Z = new Vector3(0, 0, 1);

/** Draws the arrows of the simulation: in flight, standing in stone, and carried by whoever they struck. */
export class ArrowView {
  readonly group = new Group(); private shown = new Map<number, { o: Object3D; held: boolean; dir: Vector3 }>();
  private make() {
    const src = heroModel()?.archer?.arrow, o = new Group(); if (!src) return o; const a = src.clone(true); a.traverse((n) => { n.castShadow = false; if (n.name === 'far') n.visible = false; }); a.position.z = -0.62; o.add(a); return o; // the point leads
  }
  update(sim: Simulation, views: Map<number, ActorView>, alpha: number, trail: (at: Vector3, dir: Vector3) => void) {
    const live = new Set<number>();
    for (const a of sim.archery.arrows) {
      live.add(a.id); let s = this.shown.get(a.id); if (!s) { this.shown.set(a.id, (s = { o: this.make(), held: false, dir: new Vector3() })); this.group.add(s.o); }
      if (s.held) continue;
      if (!a.stuck || s.dir.lengthSq() === 0) s.dir.set(a.vel.x, a.vel.y, a.vel.z).normalize();
      const k = a.stuck ? 1 : alpha; s.o.position.set(a.prev.x + (a.pos.x - a.prev.x) * k, a.prev.y + (a.pos.y - a.prev.y) * k, a.prev.z + (a.pos.z - a.prev.z) * k); s.o.quaternion.setFromUnitVectors(Z, s.dir);
      if (!a.stuck) { trail(s.o.position, s.dir); continue; }
      s.o.position.addScaledVector(s.dir, a.body === undefined ? 0.07 : 0.16); // it goes in a little
      if (a.body === undefined) { s.held = true; continue; }
      const view = views.get(a.body); s.held = true; if (view) this.pin(s.o, view);
    }
    for (const [id, s] of this.shown) if (!live.has(id)) { s.o.removeFromParent(); this.shown.delete(id); }
  }
  /** Fixes an arrow to the nearest bone, so that it goes wherever that part of the body goes. */
  private pin(o: Object3D, view: ActorView) {
    let best: Object3D | null = null, near = Infinity; view.root.updateMatrixWorld(true);
    view.root.traverse((b) => { if (!(b as Bone).isBone || /Bone_|Hand|Eye|Toe/.test(b.name)) return; const n = b.getWorldPosition(v).distanceToSquared(o.position); if (n < near) { near = n; best = b; } }); if (!best) return;
    const bone = best as Object3D; o.updateMatrix(); m.copy(bone.matrixWorld).invert().multiply(o.matrix); o.removeFromParent(); bone.add(o); m.decompose(o.position, o.quaternion, o.scale);
  }
  clear() { for (const s of this.shown.values()) s.o.removeFromParent(); this.shown.clear(); }
}

/** Things Ade can pick up, lying where he will find them. */
export class PickupView {
  readonly group = new Group(); private items = new Map<string, Object3D>();
  sync(sim: Simulation) {
    for (const i of sim.level.interactables) {
      if (i.kind !== 'pickup' && i.kind !== 'altar') continue; const on = sim.progress.left(i); let o = this.items.get(i.id);
      if (!o && !i.from) { o = this.build(i.gives!); if (!o) continue; const g = sim.physics.groundBelow({ x: i.x, y: (i.y ?? sim.groundY(i.x, i.z)) + 0.5, z: i.z }, 3) ?? i.y ?? 0; o.position.set(i.x, (i.y ?? g) + 0.03, i.z); o.rotation.y = i.yaw ?? 0; this.items.set(i.id, o); this.group.add(o); }
      if (o) o.visible = on;
    }
  }
  private build(arm: string): Object3D | undefined {
    const M = heroModel(); if (!M) return undefined; const o = new Group();
    if (arm === 'bow' && M.archer) {
      const b = M.archer.bow.clone(true), qv = M.archer.quiver.clone(true); // both lean where a hunter would have left them
      b.rotation.set(0.1, 0, 1.32); b.position.set(0, 0.06, 0); qv.rotation.set(-1.45, 0.5, 0); qv.position.set(0.3, 0.12, 0.42); o.add(b, qv);
    } else { const id = arm === 'oathkeeper' ? 'oathkeeper' : 'ashboundBlade', s = M.weapons.get(id)?.clone(true); if (!s) return undefined; o.add(s); }
    o.traverse((n) => { if ((n as Mesh).isMesh) n.castShadow = true; }); return o;
  }
  /** Where to let a little light catch on what is still waiting to be taken. */
  *waiting(sim: Simulation) { for (const i of sim.level.interactables) if ((i.kind === 'pickup' || i.kind === 'altar' || i.kind === 'supply') && sim.progress.left(i) && (!i.when || sim.progress.quest.holds(i.when))) { const at = sim.progress.placeOf(i); yield { x: at.x, y: (this.items.get(i.id)?.position.y ?? at.y ?? sim.groundY(at.x, at.z)) + 0.2, z: at.z, great: i.kind === 'altar' }; } }
}
