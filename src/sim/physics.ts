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

  constructor(terrain: { positions: Float32Array; indices: Uint32Array }, statics: ColliderDef[]) {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(terrain.positions, terrain.indices).setCollisionGroups(groups(WORLD_GROUP, 0xffff)));
    for (const s of statics) this.addStatic(s);
    this.controller.enableAutostep(0.42, 0.18, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((52 * Math.PI) / 180);
    this.controller.setSlideEnabled(true);
  }

  private addStatic(s: ColliderDef) {
    const d = s.shape === 'box' ? RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz) : RAPIER.ColliderDesc.cylinder(s.hh, s.r);
    d.setTranslation(s.x, s.y, s.z).setCollisionGroups(groups(s.shape === 'box' && s.rail ? RAIL_GROUP : WORLD_GROUP, 0xffff));
    if (s.shape === 'box') d.setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) });
    this.dirty = true;
    return this.world.createCollider(d);
  }

  /** Named geometry that moves or toggles: gates, seals. */
  addMover(id: string, s: ColliderDef) { this.movers.set(id, this.addStatic(s)); }
  setMover(id: string, y: number, enabled = true) {
    const c = this.movers.get(id);
    if (!c) return;
    const p = c.translation();
    c.setTranslation({ x: p.x, y, z: p.z });
    c.setEnabled(enabled);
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

  /** Camera collision: how far a small sphere can travel along dir before touching the level. */
  sweep(from: Vec3, dir: Vec3, max: number): number {
    this.sync();
    const hit = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.ball, 0, max, false, undefined, HIT_WORLD);
    return hit ? hit.time_of_impact : max;
  }

  lineOfSight(a: Vec3, b: Vec3): boolean {
    this.sync();
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    const hit = this.world.castRay(new RAPIER.Ray(a, { x: d.x / len, y: d.y / len, z: d.z / len }), len, true, undefined, HIT_WORLD);
    return !hit;
  }

  dispose() { this.world.free(); }
}
