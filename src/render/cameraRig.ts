import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { BEND_LOOK, IMPACT, type Impact, type ImpactId } from '../config/impact';
import { AIM, AIM_VIEW, CAMERA, LOW_VIEW } from '../config/tuning';
import { segmentToCapsule } from '../sim/bladeSweep';
import { alive } from '../sim/combat';
import type { Input } from '../input/input';
import { terrainHeight } from '../level/terrain';
import { aimTarget, lockTarget } from '../sim/targeting';
import { clamp, lerp, smoothstep, wrap } from '../sim/math';
import type { Simulation } from '../sim/simulation';

const C = AIM.camera;
const pivot = new Vector3(), want = new Vector3(), dir = new Vector3(), look = new Vector3(), a = new Vector3(), b = new Vector3();

/** Over-the-shoulder camera: follow, collision, lock-on framing, execution shots, cutscene shots and shake. */
export class CameraRig {
  private follow = new Vector3(); private dist: number = CAMERA.distance; private shoulder: number = CAMERA.shoulder; private fov: number = CAMERA.fov;
  private trauma = 0; private zoom = 0; private bend = 0; private leap = 0; private kick = new Vector3(); private t = 0;
  private lookAt = new Vector3(); private blend = 1; private fromPos = new Vector3(); private fromLook = new Vector3();
  private mode = ''; private orbit = 0; private exec = 0; private duel = 0; private near = 0; private drift = 0; private draw = 0; private low = 0;
  constructor(readonly cam: PerspectiveCamera) {}

  snap(sim: Simulation) { this.follow.set(sim.hero.pos.x, sim.hero.pos.y, sim.hero.pos.z); this.dist = CAMERA.distance; this.blend = 1; this.mode = ''; }
  shake(v: number) { this.trauma = Math.min(1, Math.max(this.trauma, v)); }
  /** Everything one contact does to the camera. `strength` is the player's own setting. */
  impact(id: ImpactId, x = 0, z = 0, strength = 1) { const i: Impact = IMPACT[id]; this.shake(i.shake * strength); if (i.push) this.kick.set(x * i.push * strength, 0, z * i.push * strength); if (i.zoom) this.zoom = i.zoom * strength; }

  /** What the middle of the picture rests on: the first wall or foe along the view, looking past Ade himself. */
  aimPoint(sim: Simulation) {
    const o = this.cam.position, f = this.cam.getWorldDirection(a), h = sim.hero.pos, skip = Math.max(0, (h.x - o.x) * f.x + (h.y + 1.4 - o.y) * f.y + (h.z - o.z) * f.z) + AIM_VIEW.near;
    const from = { x: o.x + f.x * skip, y: o.y + f.y * skip, z: o.z + f.z * skip }; let far = sim.physics.cast(from, f, AIM_VIEW.far) ?? AIM_VIEW.far, foe = false; const end = { x: from.x + f.x * far, y: from.y + f.y * far, z: from.z + f.z * far };
    for (const e of sim.actors) if (e.brain && alive(e) && segmentToCapsule(from, end, e).d < e.radius + 0.04) { const d = Math.max(0.3, (e.pos.x - from.x) * f.x + (e.pos.y + 1.1 - from.y) * f.y + (e.pos.z - from.z) * f.z); if (d < far) { far = d; foe = true; } }
    return { at: { x: from.x + f.x * far, y: from.y + f.y * far, z: from.z + f.z * far }, foe };
  }

  title(dt: number) {
    this.t += dt; this.orbit += dt * 0.03;
    const x = 3.6 + Math.sin(this.orbit) * 0.8, z = -30.6 + Math.cos(this.orbit * 0.7) * 0.8;
    this.cam.position.set(x, terrainHeight(x, z) + 1.9, z); this.cam.lookAt(x - 17, this.cam.position.y + 6.5, z - 60); this.setFov(46);
    this.fromPos.copy(this.cam.position); this.mode = 'title';
  }
  /** What the running shot asks of the light, and how far the picture has gone to black. */
  scene = { mood: '', dark: 0 };
  private setFov(f: number) { if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }

  private goodPos = new Vector3(); private goodTurn = new Quaternion();
  /** One number that is not a number, anywhere in the chain, would leave the screen black for good. So a view that makes no sense is thrown away and the camera starts again behind Ade. */
  update(dt: number, alpha: number, sim: Simulation, input: Input) {
    this.follows(dt, alpha, sim, input); const p = this.cam.position, q = this.cam.quaternion;
    if (Number.isFinite(p.x + p.y + p.z + q.x + q.y + q.z + q.w + this.cam.fov)) { this.goodPos.copy(p); this.goodTurn.copy(q); return; }
    console.warn('The camera lost its place and was put back.'); p.copy(this.goodPos); q.copy(this.goodTurn); this.cam.fov = this.fov = CAMERA.fov; this.cam.updateProjectionMatrix();
    this.shoulder = CAMERA.shoulder; this.trauma = this.zoom = this.bend = this.leap = this.exec = this.duel = this.near = this.drift = this.draw = this.low = this.orbit = 0; this.kick.set(0, 0, 0); this.lookAt.copy(p); this.snap(sim);
    if (!Number.isFinite(input.yaw)) input.yaw = sim.hero.yaw; if (!Number.isFinite(input.pitch)) input.pitch = 0.1;
  }
  private follows(dt: number, alpha: number, sim: Simulation, input: Input) {
    this.t += dt;
    const h = sim.hero, cs = sim.cutscene;
    const hx = lerp(h.prev.x, h.pos.x, alpha), hy = lerp(h.prev.y, h.pos.y, alpha), hz = lerp(h.prev.z, h.pos.z, alpha);
    const kXZ = 1 - Math.exp(-CAMERA.followLag * dt), kY = 1 - Math.exp(-CAMERA.verticalLag * dt);
    this.follow.x += (hx - this.follow.x) * kXZ; this.follow.z += (hz - this.follow.z) * kXZ; this.follow.y += (hy - this.follow.y) * kY;

    if (cs) {
      let t = cs.t, i = 0; const shots = cs.def.shots;
      while (i < shots.length - 1 && t > shots[i].duration) t -= shots[i++].duration;
      const s = shots[i], u = Math.min(1, t / s.duration), k = s.even ? u : smoothstep(0, 1, u); this.scene = { mood: s.mood ?? '', dark: Math.max(s.in ? 1 - t / s.in : 0, s.out ? 1 - (s.duration - t) / s.out : 0) };
      a.set(s.from.x, s.from.y, s.from.z); if (s.to) a.lerp(b.set(s.to.x, s.to.y, s.to.z), k);
      look.set(s.look.x, s.look.y, s.look.z); if (s.lookTo) look.lerp(b.set(s.lookTo.x, s.lookTo.y, s.lookTo.z), k);
      this.cam.position.copy(a); this.cam.lookAt(look); this.setFov(s.fov ?? 42); this.lookAt.copy(look); this.mode = `cut-${cs.def.id}`;
      input.yaw = h.yaw; input.pitch = 0.1; this.applyShake(dt);
      return;
    }

    this.scene.mood = ''; this.scene.dark = Math.max(0, this.scene.dark - dt * 2.5);
    const dead = h.state.name === 'dead', target = h.state.name === 'aim' ? null : lockTarget(sim);
    if (target && !dead) {
      const y = Math.atan2(target.pos.x - this.follow.x, target.pos.z - this.follow.z), d = Math.hypot(target.pos.x - this.follow.x, target.pos.z - this.follow.z);
      // Aim a little inside the target so both fighters stay framed, tighter as they close.
      const turn = 1 - Math.exp(-CAMERA.lockTurn * dt * clamp(d / 1.6, 0.25, 1));
      input.yaw += wrap(y - input.yaw) * turn;
      input.pitch += (CAMERA.lockPitch + clamp((3.2 - d) * 0.04, 0, 0.1) - (target.height > 2.2 ? 0.05 : 0) - input.pitch) * (1 - Math.exp(-4 * dt));
    }
    // Without a lock the view stays the player's. It only drifts when the foe would leave the picture, and never against the mouse.
    input.locked = !!target;
    const foeNear = !target && !dead && h.state.name !== 'aim' ? aimTarget(sim) : null, busy = h.state.name === 'attack' && h.state.otherId === foeNear?.id;
    this.near += ((foeNear ? 1 : 0) - this.near) * (1 - Math.exp(-2.2 * dt));
    let drift = 0;
    if (foeNear && (input.idle > C.rest || (busy && input.idle > 0.2))) {
      const off = wrap(Math.atan2(foeNear.pos.x - this.follow.x, foeNear.pos.z - this.follow.z) - input.yaw), past = Math.abs(off) - C.free;
      if (past > 0) drift = Math.sign(off) * Math.min(busy ? C.striking : C.rate, past * 3.2);
    }
    this.drift += (drift - this.drift) * (1 - Math.exp(-6 * dt)); if (Math.abs(this.drift) > 1e-3) input.yaw += this.drift * dt;
    this.bend += (1 - sim.clock.world - this.bend) * (1 - Math.exp(-9 * dt)); this.zoom *= Math.exp(-9 * dt);
    const executing = h.state.name === 'execute';
    this.exec += ((executing ? 1 : 0) - this.exec) * (1 - Math.exp(-(executing ? 7 : 3.5) * dt));
    this.duel += ((target && !dead ? 1 : 0) - this.duel) * (1 - Math.exp(-3.5 * dt));
    // The great finisher leaves the ground, so the camera stands back and looks up a little instead of closing in.
    this.leap += ((executing && h.state.variant ? 1 : 0) - this.leap) * (1 - Math.exp(-6 * dt));
    const yaw = input.yaw + this.exec * 0.95 + this.duel * (1 - this.exec) * (1 - this.draw) * CAMERA.lockAngle, pitch = input.pitch * (1 - this.exec * 0.6) + (dead ? 0.3 : 0);
    const aiming = h.state.name === 'aim'; this.draw += ((aiming ? 1 : 0) - this.draw) * (1 - Math.exp(-(aiming ? 11 : 7) * dt)); this.low += ((sim.player.crouching ? 1 : 0) - this.low) * (1 - Math.exp(-6 * dt)); input.aiming = aiming;
    const wantShoulder = lerp((target ? CAMERA.lockShoulder : CAMERA.shoulder) * (1 - this.exec * 0.7), AIM_VIEW.shoulder, this.draw);
    this.shoulder += (wantShoulder - this.shoulder) * (1 - Math.exp(-5 * dt));
    const foe = target?.height ?? 0;
    const wantDist = (dead ? 4.6 : aiming ? AIM_VIEW.distance : target ? CAMERA.lockDistance + clamp(foe - 2, 0, 1) * 0.8 : lerp(CAMERA.distance, LOW_VIEW.distance, this.low) + (sim.player.sprinting ? 0.35 : 0) + this.near * C.back) - this.exec * 1.0 + this.leap * 1.5 - this.bend * BEND_LOOK.near;

    const f = { x: Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    pivot.set(this.follow.x, this.follow.y + lerp(CAMERA.height, AIM_VIEW.height, this.draw) - this.low * LOW_VIEW.drop - this.exec * 0.35 + this.leap * 0.65, this.follow.z);
    // Two sweeps: first out to the shoulder, then back along the view.
    const side = Math.max(0, sim.physics.sweep(pivot, { x: rx, y: 0, z: rz }, Math.abs(this.shoulder)) - 0.02) ;
    pivot.x += rx * Math.min(this.shoulder, side); pivot.z += rz * Math.min(this.shoulder, side);
    const free = Math.max(0.35, sim.physics.sweep(pivot, { x: -f.x, y: -f.y, z: -f.z }, wantDist) - 0.05);
    this.dist += (Math.min(free, wantDist) - this.dist) * (1 - Math.exp(-(free < this.dist ? CAMERA.collisionIn : aiming ? 9 : CAMERA.collisionOut) * dt));
    this.dist = Math.min(this.dist, free + 0.12);
    want.set(pivot.x - f.x * this.dist, pivot.y - f.y * this.dist, pivot.z - f.z * this.dist);
    dir.set(f.x, f.y, f.z); look.copy(want).addScaledVector(dir, 8);

    if (this.mode.startsWith('cut') || this.mode === 'title') { this.fromPos.copy(this.cam.position); this.fromLook.copy(this.mode === 'title' ? look : this.lookAt); this.blend = this.mode === 'cut-guardian-intro' ? 1 : 0; }
    this.mode = '';
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.15); const k = smoothstep(0, 1, this.blend);
      want.lerpVectors(this.fromPos, want, k); look.lerpVectors(this.fromLook, look, k);
    }
    this.cam.position.copy(want); this.cam.lookAt(look);
    const wf = aiming ? AIM_VIEW.fov : CAMERA.fov + (sim.player.sprinting ? CAMERA.sprintFov - CAMERA.fov : 0) - this.exec * 7;
    this.fov += (wf - this.fov) * (1 - Math.exp(-(aiming ? 9 : 5) * dt)); this.setFov(this.fov - this.zoom - this.bend * BEND_LOOK.zoom);
    this.applyShake(dt);
  }

  private applyShake(dt: number) {
    this.trauma *= Math.exp(-CAMERA.shakeDecay * dt); this.kick.multiplyScalar(Math.exp(-13 * dt));
    this.cam.position.add(this.kick);
    if (this.trauma < 0.004) return;
    const s = this.trauma * 0.05, t = this.t * 47;
    this.cam.rotateX((Math.sin(t) + Math.sin(t * 1.73)) * 0.5 * s); this.cam.rotateY((Math.sin(t * 1.21 + 2) + Math.sin(t * 2.1)) * 0.5 * s); this.cam.rotateZ(Math.sin(t * 0.9 + 1) * s * 0.7);
  }
}
