import { AmbientLight, Color, DirectionalLight, FogExp2, Group, HemisphereLight, Mesh, PCFShadowMap, PointLight, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { ATMOSPHERE as A } from '../config/atmosphere';
import { ENEMIES } from '../config/enemies';
import { terrainHeight } from '../level/terrain';
import { dist2D } from '../sim/math';
import type { Simulation } from '../sim/simulation';
import type { Actor, SimEvent } from '../sim/types';
import { CharacterView } from './character/CharacterView';
import { createAshfall, createFlames, createSeal, Particles, type Flame } from './effects/particles';
import { Flares, SlashTrail } from './effects/slash';
import { createGround, createSky, createVista, createWater, skyEnvironment, SUN } from './world/backdrop';
import { createBanners, createCanopies, createGrass } from './world/foliage';
import { buildGate, buildStatics } from './world/kit';
import { worldMaterial } from './world/materials';

const HOT: [number, number, number] = [3.2, 1.7, 0.7], RED: [number, number, number] = [4.5, 0.25, 0.12], PALE: [number, number, number] = [2.4, 2.1, 1.7];

/** Everything visible in the region. Built from level data, then only reads simulation state. */
export class Stage {
  readonly root = new Group();
  readonly particles = new Particles(); readonly flares = new Flares();
  readonly views = new Map<number, CharacterView>();
  onStep?: (actor: Actor, speed: number) => void;
  onGlint?: (perilous: boolean) => void;
  private trails = new Map<number, SlashTrail>();
  private glinted = new WeakSet<object>();
  private sun = new DirectionalLight(A.sunColor, A.sunIntensity); private fill = new DirectionalLight(A.cameraFill, A.cameraFillIntensity);
  private lamps: PointLight[] = []; private flameList: Flame[] = []; private flames!: ReturnType<typeof createFlames>;
  private sky = createSky(); private vista = createVista(); private grass!: ReturnType<typeof createGrass>; private water = createWater();
  private ash = createAshfall(1100); private seal!: ReturnType<typeof createSeal>; private gate!: Mesh; private gateY = 0; private shrineFlame = -1;
  private wind = new Vector3(); private t = 0; private smokeT = 0;

  constructor(private sim: Simulation) {}

  /** Construction is split into steps so the loading bar is honest and the page never freezes for long. */
  steps(scene: Scene, gl: WebGLRenderer): [string, () => void][] {
    const { sim, root } = this, L = sim.level;
    return [
      ['Raising the sky', () => {
        gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
        scene.fog = new FogExp2(new Color().setRGB(...A.fog.near), A.fog.density);
        scene.environment = skyEnvironment(gl); scene.environmentIntensity = 0.75;
        root.add(this.sky.mesh, this.vista.mesh);
        this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(A.shadow.size); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035;
        const c = this.sun.shadow.camera, e = A.shadow.extent; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = 110;
        root.add(this.sun, this.sun.target, this.fill, this.fill.target, new HemisphereLight(A.skyFill, A.groundFill, A.fillIntensity), new AmbientLight(0xffffff, 0.12));
      }],
      ['Laying the ash', () => { root.add(createGround(L), this.water.group); }],
      ['Building the homeland', () => {
        const mat = worldMaterial();
        for (const g of buildStatics(L)) { const m = new Mesh(g, mat); m.castShadow = m.receiveShadow = true; root.add(m); }
        this.gate = new Mesh(buildGate(L.gate.width, L.gate.height), mat); this.gate.castShadow = this.gate.receiveShadow = true; this.gateY = sim.gateY;
        this.gate.position.set(L.gate.x, this.gateY, L.gate.z); root.add(this.gate);
        this.seal = createSeal(L.arena.sealHalfWidth * 2 + 3, 7); this.seal.mesh.position.set(L.arena.x, terrainHeight(0, L.arena.sealZ) + 3.4, L.arena.sealZ); root.add(this.seal.mesh);
      }],
      ['Lighting the fires', () => {
        for (const s of L.structures) {
          if (s.kind === 'brazier' && s.lit) this.flameList.push({ x: s.x, y: terrainHeight(s.x, s.z) + 1.12, z: s.z, size: 0.62 });
          if (s.kind === 'fire') this.flameList.push({ x: s.x, y: terrainHeight(s.x, s.z) + 0.05, z: s.z, size: s.size });
        }
        const sh = L.interactables.find((i) => i.kind === 'shrine')!; this.shrineFlame = this.flameList.length;
        this.flameList.push({ x: sh.x, y: terrainHeight(sh.x, sh.z) + 1.2, z: sh.z, size: 0.4 });
        this.flames = createFlames(this.flameList); root.add(this.flames.mesh);
        for (let i = 0; i < 4; i++) { const p = new PointLight(0xff7a2c, 0, 13, 1.7); this.lamps.push(p); root.add(p); }
        this.grass = createGrass(1, L); root.add(this.grass.group, createCanopies(L), createBanners(L), this.ash.points, this.particles.points, ...this.flares.meshes);
      }],
      ['Waking the dead', () => { for (const k of ['ade', 'soldier', 'brute', 'guardian'] as const) new CharacterView(k, 1).dispose(); this.sync(); }],
    ];
  }

  private sync() {
    const live = new Set(this.sim.actors.map((a) => a.id));
    for (const [id, v] of this.views) if (!live.has(id)) { this.root.remove(v.root, v.worldParts); v.dispose(); this.views.delete(id); const t = this.trails.get(id); if (t) { this.root.remove(t.mesh); this.trails.delete(id); } }
    for (const a of this.sim.actors) {
      if (this.views.has(a.id)) continue;
      const v = new CharacterView(a.kind, a.brain ? ENEMIES[a.brain.def.kind].scale : 1), t = new SlashTrail();
      v.animator.onStep = (_, sp) => this.onStep?.(a, sp);
      this.views.set(a.id, v); this.trails.set(a.id, t); this.root.add(v.root, v.worldParts, t.mesh);
    }
  }

  onEvent(e: SimEvent) {
    const P = this.particles, v = (id: number) => this.views.get(id);
    switch (e.type) {
      case 'hit': {
        const t = v(e.target); if (t) { t.uniforms.uFlash.value = e.heavy ? 0.5 : 0.26; t.shake = e.heavy ? 0.07 : 0.035; t.animator.jolt(e.heavy ? 1.1 : 0.7); }
        const player = this.sim.hero.id === e.target;
        P.burst({ at: e.at, n: e.heavy ? 26 : 14, color: player ? 0xff5030 : 0xff7a28, intensity: 2.4, speed: [2, e.heavy ? 9 : 6], size: [0.025, 0.06], life: [0.15, 0.45], glow: 1, gravity: 9, dir: { x: e.dirX * 0.7, y: 0.35, z: e.dirZ * 0.7 }, spread: 0.7, drag: 3 });
        P.burst({ at: e.at, n: e.heavy ? 12 : 7, color: player ? 0x3c1512 : 0x4a4340, speed: [0.6, 2.6], size: [0.2, 0.42], life: [0.4, 0.9], glow: 0, gravity: -0.3, dir: { x: e.dirX, y: 0.2, z: e.dirZ }, drag: 3.5, grow: 1.4 });
        break;
      }
      case 'blocked': P.burst({ at: e.at, n: 16, color: 0xffc070, intensity: 2.4, speed: [2, 7], size: [0.02, 0.045], life: [0.1, 0.35], glow: 1, gravity: 10 }); this.flares.spawn('glint', e.at, 0.7, 0.12, HOT); break;
      case 'parried': P.burst({ at: e.at, n: 52, color: 0xffd08a, intensity: 3.4, speed: [3, 13], size: [0.02, 0.055], life: [0.15, 0.6], glow: 1, gravity: 12, drag: 2.5 }); this.flares.spawn('glint', e.at, 1.5, 0.16, [2, 1.5, 0.85]); break;
      case 'postureBreak': P.burst({ at: e.at, n: 60, color: 0xff8a30, intensity: 3, speed: [2, 10], size: [0.025, 0.07], life: [0.3, 0.9], glow: 1, gravity: 6 }); this.flares.spawn('glint', e.at, 2.1, 0.28, HOT); this.flares.spawn('ring', { ...e.at, y: e.at.y - 1.1 }, 4.5, 0.45, HOT); { const t = v(e.actor); if (t) t.uniforms.uFlash.value = 1.1; } break;
      case 'executeImpact': { const t = v(e.target); if (t) { t.uniforms.uFlash.value = 1.3; t.shake = 0.08; }
        P.burst({ at: e.at, n: e.final ? 220 : 90, color: 0xff6a20, intensity: 3.2, speed: [1.5, e.final ? 13 : 8], size: [0.025, 0.08], life: [0.3, 1.3], glow: 1, gravity: 4 });
        P.burst({ at: e.at, n: e.final ? 60 : 24, color: 0x3a3431, speed: [0.5, 3.4], size: [0.4, 0.9], life: [0.7, 1.8], glow: 0, gravity: -0.4, grow: 1.7 });
        if (e.final) this.flares.spawn('ring', { ...e.at, y: e.at.y - 1 }, 14, 0.9, HOT); break; }
      case 'death': P.burst({ at: { ...e.at, y: e.at.y + 0.6 }, n: 36, color: 0x4b4541, speed: [0.3, 1.6], size: [0.3, 0.7], life: [1, 2.4], glow: 0, gravity: -0.5, jitter: 1, grow: 1.4 }); break;
      case 'shock': P.burst({ at: { ...e.at, y: e.at.y + 0.15 }, n: 46, color: 0x5d5048, speed: [2.5, 7], size: [0.5, 1.1], life: [0.5, 1.2], glow: 0, gravity: -0.2, spread: 1, dir: { x: 0, y: 0.15, z: 0 }, drag: 3.6, grow: 1.6 }); P.burst({ at: { ...e.at, y: e.at.y + 0.2 }, n: 40, color: 0xff6a20, intensity: 2.6, speed: [3, 10], size: [0.03, 0.07], life: [0.3, 0.8], glow: 1, gravity: 11, dir: { x: 0, y: 0.8, z: 0 } }); this.flares.spawn('ring', e.at, e.radius * 2.3, 0.5, HOT); break;
      case 'phase': P.burst({ at: { ...e.at, y: e.at.y + 1.2 }, n: 240, color: 0xff5a18, intensity: 3.2, speed: [3, 14], size: [0.03, 0.09], life: [0.5, 1.6], glow: 1, gravity: 2 }); this.flares.spawn('ring', e.at, 13, 0.8, RED); { const t = v(e.actor); if (t) { t.uniforms.uCrack.value = 1.5; t.uniforms.uFlash.value = 1.2; } } break;
      case 'perfectDodge': { const h = this.sim.hero.pos; this.flares.spawn('ring', h, 3.6, 0.5, PALE); P.burst({ at: { x: h.x, y: h.y + 1, z: h.z }, n: 26, color: 0xcfd8ff, intensity: 1.6, speed: [0.5, 3], size: [0.02, 0.05], life: [0.4, 1], glow: 1, gravity: -1, jitter: 0.9 }); break; }
      case 'dodge': { const h = this.sim.hero.pos; P.burst({ at: { x: h.x, y: h.y + 0.12, z: h.z }, n: 10, color: 0x5d5249, speed: [0.5, 1.8], size: [0.25, 0.5], life: [0.35, 0.8], glow: 0, gravity: -0.2, jitter: 0.5, grow: 1.5 }); break; }
      case 'heal': { const h = this.sim.hero.pos; P.burst({ at: { x: h.x, y: h.y + 0.9, z: h.z }, n: 46, color: 0xffb257, intensity: 2, speed: [0.2, 1.1], size: [0.02, 0.05], life: [0.7, 1.6], glow: 1, gravity: -1.6, jitter: 1.1 }); break; }
      case 'checkpoint': if (e.rest) { const f = this.flameList[this.shrineFlame]; this.flames.setSize(this.shrineFlame, 1.0); f.size = 1.0; P.burst({ at: f, n: 110, color: 0xffa040, intensity: 2.6, speed: [0.5, 4], size: [0.02, 0.06], life: [0.8, 2.2], glow: 1, gravity: -1.2, dir: { x: 0, y: 0.8, z: 0 } }); } break;
      case 'gate': { const g = this.sim.level.gate; if (e.phase === 'start') for (let i = -2; i <= 2; i++) P.burst({ at: { x: g.x + i, y: this.gateY + 3.4, z: g.z + 1.2 }, n: 14, color: 0x6a594c, speed: [0.2, 1], size: [0.4, 0.9], life: [1.2, 2.8], glow: 0, gravity: 1.4, jitter: 0.6, grow: 1.2 }); break; }
      case 'respawn': this.sync(); for (const c of this.views.values()) c.resetCloth(); break;
    }
  }

  update(dt: number, alpha: number, cam: PerspectiveCamera, viewportH: number, gameDt: number) {
    this.t += dt; const t = this.t, { sim } = this, h = sim.hero;
    this.wind.set(A.wind[0], t * 2.2, A.wind[1]);
    this.sync();
    for (const a of sim.actors) {
      const v = this.views.get(a.id)!, near = a === h || dist2D(a.pos, h.pos) < 48;
      v.root.visible = near; v.worldParts.visible = near;
      if (!near) continue;
      v.update(a, sim, gameDt, alpha, this.wind, a === h); v.setShadow(a === h || dist2D(a.pos, h.pos) < A.shadow.extent + 4);
      const s = a.state, atk = s.name === 'attack' ? s.attack! : null;
      const on = atk ? s.t > atk.windup * 0.72 && s.t < atk.windup + atk.active + 0.05 : s.name === 'execute' && s.t > 0.72 && s.t < 0.95;
      const tr = this.trails.get(a.id)!;
      if (a === h) sim.player.focus > 0 ? tr.color.setRGB(0.95, 1.3, 2.4) : atk?.reaction === 'heavy' ? tr.color.setRGB(1.1, 0.62, 0.24) : tr.color.setRGB(0.55, 0.42, 0.27);
      else atk && !atk.blockable ? tr.color.setRGB(3.4, 0.35, 0.15) : tr.color.setRGB(1.7, 0.72, 0.32);
      tr.update(sim.frozen ? 0 : gameDt, v.base, v.tip, on);
      if (a.brain && atk) {
        // Tells: perilous attacks burn red for the whole windup; the rest flash steel just before they land.
        const left = atk.windup - s.t, u = v.uniforms;
        if (!atk.blockable) { u.uTellColor.value.setRGB(4, 0.2, 0.08); u.uTell.value = left > 0 ? 1.0 + 0.5 * Math.sin(t * 24) : 0; } else u.uTell.value *= Math.exp(-10 * dt);
        if (!this.glinted.has(s) && (atk.blockable ? left < 0.3 : s.t > 0.05)) { this.glinted.add(s); this.flares.spawn('glint', v.tip, atk.blockable ? 0.95 : 2.4, atk.blockable ? 0.22 : 0.45, atk.blockable ? PALE : RED); this.onGlint?.(!atk.blockable); if (atk.blockable) { u.uTellColor.value.setRGB(2, 1.7, 1.3); u.uTell.value = 0.8; } }
      } else if (a.brain) v.uniforms.uTell.value *= Math.exp(-10 * dt);
      if (a.brain?.def.kind === 'guardian' && a.brain.phase > 0 && a.state.name !== 'dead' && Math.random() < dt * 26) this.particles.burst({ at: { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z }, n: 1, color: 0xff6a20, intensity: 2.4, speed: [0.1, 0.7], size: [0.02, 0.05], life: [0.8, 1.6], glow: 1, gravity: -1.4, jitter: 1 });
      if (v.dissolve > 0.02 && v.dissolve < 0.95 && Math.random() < dt * 50) this.particles.burst({ at: { x: a.pos.x, y: a.pos.y + 0.5, z: a.pos.z }, n: 2, color: 0xff7a30, intensity: 2, speed: [0.1, 0.8], size: [0.015, 0.045], life: [0.8, 2], glow: 1, gravity: -1.2, jitter: 1.1 });
    }

    // Shadows cover the ground around Ade, snapped to texels so edges do not crawl.
    const e = A.shadow.extent, texel = (e * 2) / A.shadow.size, f = this.sun.target.position, fx = cam.position.x * 0.35 + h.pos.x * 0.65, fz = cam.position.z * 0.35 + h.pos.z * 0.65;
    f.set(Math.round(fx / texel) * texel, h.pos.y, Math.round(fz / texel) * texel - 6);
    if (sim.cutscene || !h) f.set(cam.position.x, cam.position.y - 1, cam.position.z - 10);
    this.sun.position.copy(f).addScaledVector(SUN, 55);
    this.fill.position.copy(cam.position).add({ x: 0, y: 3, z: 0 } as Vector3); cam.getWorldDirection(this.fill.target.position).add(cam.position);

    // Four lamps follow the nearest flames. The count never changes, so shaders never recompile mid-fight.
    const fl = this.flameList.map((q, i) => ({ i, d: Math.hypot(q.x - f.x, q.z - f.z) })).sort((p, q) => p.d - q.d);
    this.lamps.forEach((l, i) => { const q = this.flameList[fl[i].i]; l.position.set(q.x, q.y + q.size * 0.9, q.z); l.intensity = 15 * q.size * (0.85 + 0.1 * Math.sin(t * 11 + i * 2) + 0.08 * Math.sin(t * 23.7 + i)) * Math.max(0, 1 - fl[i].d / 34); });
    if ((this.smokeT -= dt) < 0) {
      this.smokeT = 0.16;
      for (const q of fl.slice(0, 4)) { const s = this.flameList[q.i]; if (q.d > 40) continue;
        this.particles.burst({ at: { x: s.x, y: s.y + s.size * 1.6, z: s.z }, n: 1, color: 0x2b2624, speed: [0.3, 0.8], size: [0.5 * s.size + 0.2, 1.1 * s.size + 0.2], life: [2, 4], glow: 0, gravity: -0.35, dir: { x: 0.5, y: 1, z: 0.2 }, spread: 0.2, drag: 0.4, grow: 2.4 });
        if (Math.random() < 0.6) this.particles.burst({ at: { x: s.x, y: s.y + 0.3, z: s.z }, n: 1, color: 0xff7a30, intensity: 2.6, speed: [0.5, 1.6], size: [0.015, 0.035], life: [1, 2.4], glow: 1, gravity: -0.7, dir: { x: 0.3, y: 1, z: 0.1 }, spread: 0.4, drag: 0.7, jitter: 0.3 });
      }
    }

    const px = viewportH / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.gate.position.y = this.gateY + sim.progress.gate * sim.level.gate.height * 0.93 + (sim.progress.gateMoving ? Math.sin(t * 50) * 0.008 : 0);
    this.seal.update(t, dt, sim.progress.sealed); this.sky.update(t); this.vista.update(t); this.grass.update(t, cam.position.z); this.water.update(t); this.flames.update(t);
    this.ash.update(t, px); this.particles.update(gameDt, px); this.flares.update(gameDt, cam);
  }
}
