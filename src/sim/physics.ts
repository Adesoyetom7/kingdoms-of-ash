import RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderDef } from '../level/colliders';
import type { Vec3 } from '../level/types';
import type { Actor } from './types';

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

const WORLD_GROUP = 0x0001;
const ACTOR_GROUP = 0x0002;
const RAIL_GROUP = 0x0004;
const groups = (member: number, filter: number) => (member << 16) | filter;
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
/** Queries that should only see level geometry. */
const HIT_WORLD = groups(0xffff, WORLD_GROUP);
/** What a walking character bumps into: level geometry plus the unseen rails. */
const WALK = groups(0xffff, WORLD_GROUP | RAIL_GROUP);

/**
 * Thin wrapper over Rapier. Characters are kinematic capsules resolved against static level geometry;
 * character-versus-character spacing is handled by the simulation, which keeps melee predictable.
 */
export class Physics {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private controller = this.world.createCharacterController(0.03);
  private colliders = new Map<number, RAPIER.Collider>();
  private movers = new Map<string, RAPIER.Collider>();
  private ball = new RAPIER.Ball(0.22);
  private dirty = true;
  private stepping = true;

  constructor(terrain: { positions: Float32Array; indices: Uint32Array }, statics: ColliderDef[]) {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(terrain.positions, terrain.indices).setCollisionGroups(groups(WORLD_GROUP, 0xffff)));
    for (const s of statics) this.addStatic(s);
    this.controller.enableAutostep(0.42, 0.18, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((52 * Math.PI) / 180);
    this.controller.setSlideEnabled(true);
  }

  addStatic(s: ColliderDef) {
    const d = s.shape === 'box' ? RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz) : RAPIER.ColliderDesc.cylinder(s.hh, s.r);
    d.setTranslation(s.x, s.y, s.z).setCollisionGroups(groups(s.shape === 'box' && s.rail ? RAIL_GROUP : WORLD_GROUP, 0xffff));
    if (s.shape === 'box') { const sy = Math.sin(s.yaw / 2), cy = Math.cos(s.yaw / 2), sx = Math.sin((s.tilt ?? 0) / 2), cx = Math.cos((s.tilt ?? 0) / 2); d.setRotation({ x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx }); }
    this.dirty = true;
    return this.world.createCollider(d);
  }

  /** Named geometry that moves or toggles: gates, seals. */
  addMover(id: string, s: ColliderDef) { this.movers.set(id, this.addStatic(s)); }
  /** Told whenever something solid has moved. */
  moved?: () => void;
  setMover(id: string, y: number, enabled = true) {
    const c = this.movers.get(id);
    if (!c) return;
    const p = c.translation();
    c.setTranslation({ x: p.x, y, z: p.z });
    c.setEnabled(enabled); this.moved?.();
    this.dirty = true;
  }

  addActor(a: Actor) {
    const d = RAPIER.ColliderDesc.capsule(a.height / 2 - a.radius, a.radius).setCollisionGroups(groups(ACTOR_GROUP, WORLD_GROUP | RAIL_GROUP));
    const c = this.world.createCollider(d);
    a.collider = c.handle;
    this.colliders.set(a.id, c);
    this.place(a);
  }
  removeActor(a: Actor) {
    const c = this.colliders.get(a.id);
    if (c) this.world.removeCollider(c, false);
    this.colliders.delete(a.id);
  }
  place(a: Actor) {
    this.colliders.get(a.id)?.setTranslation({ x: a.pos.x, y: a.pos.y + a.height / 2, z: a.pos.z });
    this.dirty = true;
  }

  /** Slides the actor by the delta and reports whether it ended on the ground. */
  move(a: Actor, dx: number, dy: number, dz: number) {
    this.sync();
    // In the air nobody steps up onto things: that would look like being lifted by a string.
    if (a.grounded !== this.stepping) { this.stepping = a.grounded; if (a.grounded) this.controller.enableAutostep(0.42, 0.18, false); else this.controller.disableAutostep(); }
    const c = this.colliders.get(a.id)!;
    this.controller.computeColliderMovement(c, { x: dx, y: dy, z: dz }, undefined, WALK);
    const m = this.controller.computedMovement();
    a.pos.x += m.x; a.pos.y += m.y; a.pos.z += m.z;
    c.setTranslation({ x: a.pos.x, y: a.pos.y + a.height / 2, z: a.pos.z });
    a.grounded = this.controller.computedGrounded();
  }

  /** Rapier refreshes its query structures on step; there are no dynamic bodies so this is cheap. */
  sync() {
    if (!this.dirty) return;
    this.world.step();
    this.dirty = false;
  }

  groundBelow(p: Vec3, max: number): number | null {
    this.sync();
    const hit = this.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), max, true, undefined, HIT_WORLD);
    return hit ? p.y - hit.timeOfImpact : null;
  }

  /** The tilt of the ground underfoot: its normal, or null when there is none within reach. */
  tilt(p: Vec3): Vec3 | null {
    this.sync();
    return this.world.castRayAndGetNormal(new RAPIER.Ray({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: -1, z: 0 }), 1, true, undefined, HIT_WORLD)?.normal ?? null;
  }
  /** Metres a standing body could go towards `yaw` before something above step height stops it, or null when the way is open. */
  ahead(p: Vec3, yaw: number, max: number): number | null {
    this.sync();
    return this.world.castShape({ x: p.x, y: p.y + 1.0, z: p.z }, UPRIGHT, { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }, this.pillar(0.34), 0, max, true, undefined, WALK)?.time_of_impact ?? null;
  }

  /** Camera collision: how far a small sphere can travel along dir before touching the level. */
  sweep(from: Vec3, dir: Vec3, max: number): number {
    this.sync();
    const hit = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.ball, 0, max, false, undefined, HIT_WORLD);
    return hit ? hit.time_of_impact : max;
  }

  /** Is there room for a standing body here? */
  roomFor(p: Vec3, r: number): boolean {
    this.sync();
    return !this.world.intersectionWithShape({ x: p.x, y: p.y + 1.0, z: p.z }, UPRIGHT, this.pillar(r), undefined, WALK);
  }
  /** Can a body walk straight from a to b? Nothing in the way, and ground underfoot all along. */
  clearWalk(a: Vec3, b: Vec3, r: number): boolean {
    this.sync();
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, len = Math.hypot(d.x, d.z); if (len < 0.05) return true;
    if (this.world.castShape({ x: a.x, y: a.y + 1.0, z: a.z }, UPRIGHT, d, this.pillar(r), 0, 1, false, undefined, WALK)) return false;
    // Ground is asked for by turns under the left foot and the right, so that the edge of a bridge counts as an edge.
    for (let s = 0.35, e = 0.28; s < len; s += 0.35, e = -e) { const k = s / len; if (this.groundBelow({ x: a.x + d.x * k - (d.z / len) * e, y: a.y + d.y * k + 1.1, z: a.z + d.z * k + (d.x / len) * e }, 2.4) === null) return false; }
    return true;
  }
  private pillars = new Map<number, RAPIER.Capsule>();
  /** Starts above step height, so kerbs and rubble edges do not count as walls. */
  private pillar(r: number) { let p = this.pillars.get(r); if (!p) this.pillars.set(r, (p = new RAPIER.Capsule(0.5 - r * 0.5, r))); return p; }

  /** Metres along a unit direction until the level stops it, or null. */
  cast(from: Vec3, dir: Vec3, max: number): number | null { this.sync(); return this.world.castRay(new RAPIER.Ray(from, dir), max, true, undefined, HIT_WORLD)?.timeOfImpact ?? null; }

  lineOfSight(a: Vec3, b: Vec3): boolean {
    this.sync();
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    const hit = this.world.castRay(new RAPIER.Ray(a, { x: d.x / len, y: d.y / len, z: d.z / len }), len, true, undefined, HIT_WORLD);
    return !hit;
  }

  dispose() { this.world.free(); }
}
