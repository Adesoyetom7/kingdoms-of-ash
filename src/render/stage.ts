import { AmbientLight, Color, DirectionalLight, FogExp2, Group, HemisphereLight, Mesh, PCFShadowMap, PointLight, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { BLESSED_HIT, hitImpact, IMPACT, TRAILS, type Impact, type ImpactId } from '../config/impact';
import { ATMOSPHERE as A, SCENE_MOODS } from '../config/atmosphere';
import { SKY, Weather } from './effects/weather';
import { CORRUPTION } from '../config/ashbound';
import { ENEMIES } from '../config/enemies';
import { engaged, RISING, risen } from '../sim/enemy';
import type { Ground } from '../audio/audio';
import { RESURRECTION } from '../config/enemies';
import { terrainHeight } from '../level/terrain';
import { footOf } from '../level/placement';
import { ASSETS } from '../config/environment';
import { dist2D } from '../sim/math';
import type { Simulation } from '../sim/simulation';
import type { Vec3 } from '../level/types';
import type { Actor, SimEvent } from '../sim/types';
import { CharacterView } from './character/CharacterView';
import { HeroView } from './character/native/HeroView';
import { heroModel } from './character/native/heroModel';
import { foeModel } from './character/native/ashboundModel';
import { BODIES, type AshboundKind } from '../config/ashbound';
import { AshboundView } from './character/native/ashboundView';
import type { ActorView } from './character/view';
import { CONTACT, ContactShadows } from './effects/contact';
import { createAshfall, createFlames, Particles, type Flame } from './effects/particles';
import { Flares, SlashTrail, WrathWave } from './effects/slash';
import { ArrowView, PickupView } from './effects/arrows';
import { ARSENAL } from '../config/arsenal';
import { ATTACKS } from '../config/attacks';
import { AssetField } from './world/assets';
import { createGround, groundMix, createSky, createWater, skyEnvironment, SUN } from './world/backdrop';
import { createBanners, createGrass } from './world/foliage';
import { createLeaves } from './world/trees';
import { createVista } from './world/vista';
import { Ways } from './world/ways';
import { PHONE } from '../state/device';
import { LITE, QUALITY, type Quality } from '../config/quality';
import { buildGate, buildStatics } from './world/kit';
import { worldMaterial } from './world/materials';

type RGB = [number, number, number];
const HOT: [number, number, number] = [3.2, 1.7, 0.7], RED: [number, number, number] = [4.5, 0.25, 0.12], PALE: [number, number, number] = [2.4, 2.1, 1.7];

const EXTENT = PHONE ? LITE.shadow : A.shadow.extent;
/** Everything visible in the region. Built from level data, then only reads simulation state. */
export class Stage {
  readonly root = new Group();
  readonly particles = new Particles(); readonly flares = new Flares(); private wrath = new WrathWave(ATTACKS.wrath.arc);
  readonly views = new Map<number, ActorView>();
  onStep?: (actor: Actor, speed: number) => void;
  onGlint?: (perilous: boolean) => void;
  private trails = new Map<number, SlashTrail>();
  private glinted = new WeakSet<object>();
  private sun = new DirectionalLight(A.sunColor, A.sunIntensity); private fill = new DirectionalLight(A.cameraFill, A.cameraFillIntensity);
  private lamps: PointLight[] = []; private flameList: Flame[] = []; private flames!: ReturnType<typeof createFlames>;
  private sky = createSky(); private vista = createVista(); private grass!: ReturnType<typeof createGrass>; private leaves!: ReturnType<typeof createLeaves>; private water = createWater();
  private ash = createAshfall(1100); private ways!: Ways; private statics: Mesh[] = []; private gate!: Mesh; private assets!: AssetField; private gateY = 0; private shrineFlame = -1;
  private wind = new Vector3(); private t = 0; private smokeT = 0;

  /** The name of a light from SCENE_MOODS while a cutscene shows another time. */
  scene = ''; private gold = new PointLight(0xffb44a, 0, 16, 1.5); private goldT = 0; readonly weather = new Weather(); private fog!: FogExp2; private hemi!: HemisphereLight; private tint = new Color();
  private gl: WebGLRenderer | null = null; private turn = 0;
  private contact = new ContactShadows(); private arrows = new ArrowView(); private pickups = new PickupView();

  constructor(private sim: Simulation) {}

  /** Shows another run of the game in the same place: the training ground, or the story again. */
  show(sim: Simulation) { this.sim = sim; this.arrows.clear(); this.pickups.group.visible = !sim.level.loadout; this.sync(); for (const v of this.views.values()) v.resetCloth(); }
  hero() { return this.views.get(this.sim.hero.id); }
  setQuality(q: Quality) { this.assets?.setDetail(QUALITY[PHONE ? 'phone' : q].detail); const n = QUALITY[q].shadow, s = this.sun.shadow; if (s.mapSize.x === n) return; s.mapSize.setScalar(n); s.map?.dispose(); s.map = null as never; }

  /** Construction is split into steps so the loading bar is honest and the page never freezes for long. */
  steps(scene: Scene, gl: WebGLRenderer): [string, () => void][] {
    const { sim, root } = this, L = sim.level; this.gl = gl;
    return [
      ['Raising the sky', () => {
        gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
        scene.fog = this.fog = new FogExp2(new Color().setRGB(...A.fog.near), A.fog.density);
        scene.environment = skyEnvironment(gl); scene.environmentIntensity = 0.95;
        root.add(this.sky.mesh, this.vista.mesh);
        this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(A.shadow.size); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = A.shadow.soft; this.sun.shadow.intensity = A.shadow.strength;
        const c = this.sun.shadow.camera, e = EXTENT; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = 110;
        root.add(this.contact.mesh, this.sun, this.sun.target, this.fill, this.fill.target, ...(PHONE ? [] : [this.gold]), (this.hemi = new HemisphereLight(A.skyFill, A.groundFill, A.fillIntensity)), new AmbientLight(0xffffff, A.ambient), this.weather.group);
      }],
      ['Laying the ash', () => { root.add(createGround(L), this.water.group); }],
      ['Building the homeland', () => {
        const mat = worldMaterial();
        for (const g of buildStatics(L)) { const m = new Mesh(g, mat); m.castShadow = m.receiveShadow = true; root.add(m); this.statics.push(m); }
        this.assets = new AssetField(L); root.add(this.assets.group);
        this.gate = new Mesh(buildGate(L.gate.width, L.gate.height), mat); this.gate.castShadow = this.gate.receiveShadow = true; this.gateY = sim.gateY;
        this.gate.position.set(L.gate.x, this.gateY, L.gate.z); root.add(this.gate);
        this.ways = new Ways(L, mat); root.add(this.ways.group);
      }],
      ['Lighting the fires', () => {
        for (const s of L.structures) {
          if (s.kind === 'brazier' && s.lit) this.flameList.push({ x: s.x, y: terrainHeight(s.x, s.z) + 1.12, z: s.z, size: 0.62 });
          if (s.kind === 'asset' && !s.cold && ASSETS[s.id].flame) { const f = ASSETS[s.id].flame!; this.flameList.push({ x: s.x, y: footOf(s) + f.y * s.scale, z: s.z, size: f.size * s.scale }); }
          if (s.kind === 'fire') this.flameList.push({ x: s.x, y: terrainHeight(s.x, s.z) + 0.05, z: s.z, size: s.size });
        }
        const sh = L.interactables.find((i) => i.kind === 'shrine')!; this.shrineFlame = this.flameList.length;
        this.flameList.push({ x: sh.x, y: (sh.y ?? terrainHeight(sh.x, sh.z)) + 1.52, z: sh.z - 1.7, size: 0.4 });
        this.flames = createFlames(this.flameList); root.add(this.flames.mesh);
        for (let i = 0; i < (PHONE ? LITE.lamps : 4); i++) { const p = new PointLight(A.fire.color, 0, A.fire.reach, 1.6); this.lamps.push(p); root.add(p); }
        this.grass = createGrass(PHONE ? QUALITY.phone.grass : 1, L); root.add(this.grass.group, (this.leaves = createLeaves(L)).group, createBanners(L), this.ash.points, this.particles.points, this.arrows.group, this.pickups.group, this.wrath.mesh, ...this.flares.meshes); this.pickups.sync(this.sim);
      }],
      ['Waking the dead', () => { for (const k of [...(heroModel() ? [] : ['ade' as const]), ...(['soldier', 'brute', 'general'] as const).filter((k) => !foeModel(k))] as const) new CharacterView(k, 1).dispose(); this.sync(); }],
    ];
  }

  private sync() {
    const live = new Set(this.sim.actors.map((a) => a.id));
    for (const [id, v] of this.views) if (!live.has(id)) { this.root.remove(v.root, v.worldParts); v.dispose(); this.views.delete(id); const t = this.trails.get(id); if (t) { this.root.remove(t.mesh); this.trails.delete(id); } }
    for (const a of this.sim.actors) {
      if (this.views.has(a.id)) continue;
      const hero = a.kind === 'ade' ? heroModel() : null, ash = foeModel(a.kind), sp0 = a.brain?.spawn, v: ActorView = hero ? new HeroView(hero) : ash ? new AshboundView(ash, BODIES[a.kind as AshboundKind], sp0?.size, sp0?.tone) : new CharacterView(a.kind, a.brain ? ENEMIES[a.brain.def.kind].scale : 1), t = new SlashTrail();
      v.animator.onStep = (_, sp) => { this.onStep?.(a, sp); if (ash && sp > 2.6 && dist2D(a.pos, this.sim.hero.pos) < 16) this.puff(a.pos, 2, 0.5); };
      this.views.set(a.id, v); this.trails.set(a.id, t); this.root.add(v.root, v.worldParts, t.mesh);
    }
  }

  /** Ash kicked up from the ground. */
  private puff(at: Vec3, n: number, power: number) { this.particles.burst({ at: { x: at.x, y: at.y + 0.08, z: at.z }, n, color: 0x5d5249, speed: [0.5 * power, 2.4 * power], size: [0.16, 0.42], life: [0.35, 0.9], glow: 0, gravity: -0.2, dir: { x: 0, y: 0.15, z: 0 }, drag: 3.5, grow: 1.5, jitter: 0.25 }); }
  /** What only the Ashbound do: a few embers leaking from the cracks, dust under a heavy blow or a falling body, and a last breath of fire. */
  private ashbound(a: Actor, v: AshboundView, dt: number) {
    const s = a.state, E = CORRUPTION.embers, far = dist2D(a.pos, this.sim.hero.pos), P = this.particles; if (far > E.range) return;
    if (s.name !== 'dead' && s.name !== 'dormant' && Math.random() < dt * (engaged(a) ? E.fight : E.calm)) { const on = Math.random(), p = on < 0.35 ? v.face : on < 0.55 ? v.base : { x: a.pos.x, y: a.pos.y + 1.25, z: a.pos.z }; P.burst({ at: p, n: 1, color: 0xff3a14, intensity: 2.2, speed: [0.05, 0.35], size: [0.01, 0.022], life: [0.7, 1.5], glow: 1, gravity: -0.7, jitter: 0.28 }); }
    const once = (t: number, f: () => void) => { if (s.t >= t && !this.landed.has(s)) { this.landed.add(s); f(); } };
    if (s.name === 'attack' && s.attack!.reaction !== 'light') once(s.attack!.windup, () => this.puff(a.pos, 9, 1));
    if (s.name === 'knockdown' || s.name === 'dead') once(s.name === 'dead' ? CORRUPTION.death.down[s.variant ?? 0] : 0.55, () => { this.puff(a.pos, 18, 1.1); this.onFall?.(a); });
    if (s.name === 'broken') once(0.55, () => { this.puff(a.pos, 7, 0.7); });
  }
  private glimmer = 0;
  private landed = new WeakSet<object>(); onFall?: (a: Actor) => void;

  /** Sparks, dust, stone chips and light for one contact. `along` is the way the steel or the blow was going. */
  private impact(id: ImpactId, at: Vec3, along: Vec3, struck?: ActorView, warm = 0xffa550) {
    const i: Impact = IMPACT[id], P = this.particles, d = { x: along.x * 0.8, y: along.y * 0.8 + 0.25, z: along.z * 0.8 };
    if (i.sparks) {
      P.burst({ at, n: i.sparks, color: warm, intensity: 3.2, speed: [1.5, i.speed ?? 6], size: [0.012, 0.024], life: [0.12, 0.5], glow: 1, gravity: 13, drag: 2.6, dir: d, spread: 0.75, streak: 7 });
      P.burst({ at, n: Math.ceil(i.sparks / 5), color: 0xff7a28, intensity: 2, speed: [0.5, 2.5], size: [0.02, 0.05], life: [0.2, 0.6], glow: 1, gravity: 4, dir: d, drag: 3 });
    }
    if (i.dust) P.burst({ at, n: i.dust, color: 0x4a4340, speed: [0.6, 2.8], size: [0.18, 0.42], life: [0.4, 0.9], glow: 0, gravity: -0.3, dir: { x: along.x, y: 0.2, z: along.z }, drag: 3.5, grow: 1.4 });
    if (i.debris) P.burst({ at, n: i.debris, color: 0x2a2421, speed: [1.5, 5.5], size: [0.03, 0.075], life: [0.5, 1.1], glow: 0, gravity: 13, dir: { x: along.x * 0.6, y: 0.9, z: along.z * 0.6 }, spread: 0.6, drag: 0.6 });
    if (i.flare) this.flares.spawn('glint', at, i.flare, 0.13 + i.flare * 0.04, HOT);
    if (struck) { if (i.flash) struck.uniforms.uFlash.value = i.flash; if (i.rattle) struck.shake = i.rattle; }
  }

/** What is underfoot, for footsteps: built stone and paving ring, everything else is earth. */
  /** What a foot meets there. */
  groundAt(p: { x: number; y: number; z: number }): Ground {
    const L = this.sim.level; if (p.y > terrainHeight(p.x, p.z) + 0.3) return L.barriers.some((b) => b.look === 'bridge' && Math.abs(b.x - p.x) < b.w / 2 + 0.4 && Math.abs(b.z - p.z) < (b.d ?? 2) / 2 + 0.4) ? 'wood' : 'stone';
    const [grass, paved] = groundMix(p.x, p.z, []); return paved > 0.45 ? 'stone' : grass > 0.62 || (L.cover ?? []).some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r) ? 'grass' : 'earth';
  }
  /** By the shrine of the ancestors, or in the hall before it. */
  holyAt(p: { x: number; z: number }) { return this.holy.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 24); }
  private get holy() { return (this.holies ??= this.sim.level.structures.flatMap((s) => (s.kind === 'asset' && s.id === 'ancestralShrine' ? [{ x: s.x, z: s.z }] : []))); }
  private holies: { x: number; z: number }[] | null = null;
  /** How near the closest flame is, 0 to 1. */
  fireAt(p: { x: number; z: number }) { let k = 0; for (const f of this.flameList) k = Math.max(k, f.size * (1 - Math.hypot(f.x - p.x, f.z - p.z) / 11)); return Math.min(1, k); }
  /** A blow of the awakened Oathkeeper. */
  private golden(e: Extract<SimEvent, { type: 'hit' }>) { return e.attacker === this.sim.hero.id && !!this.sim.player.awakened && e.attack !== 'arrow'; }
  private bless(at: Vec3, heavy: boolean) {
    this.particles.burst({ at, n: BLESSED_HIT.motes[heavy ? 1 : 0], color: 0xffc866, intensity: 2.2, speed: [0.3, heavy ? 2.6 : 1.6], size: [0.012, 0.03], life: [0.5, 1.3], glow: 1, gravity: -1.1, drag: 2.4, jitter: 0.18 });
    if (heavy) this.flares.spawn('ring', { ...at, y: this.sim.hero.pos.y }, BLESSED_HIT.ring, 0.34, [1.3, 0.8, 0.28]);
  }
  onEvent(e: SimEvent) {
    const P = this.particles, v = (id: number) => this.views.get(id);
    switch (e.type) {
      case 'hit': {
        const t = v(e.target), player = this.sim.hero.id === e.target, id = hitImpact(e, player), i: Impact = IMPACT[id];
        this.impact(id, e.at, e.cut ?? { x: e.dirX, y: 0, z: e.dirZ }, t, player ? 0xff6a38 : this.golden(e) ? 0xffbe52 : 0xffa550); if (this.golden(e)) this.bless(e.at, e.heavy); t?.animator.jolt(i.jolt ?? 0.7, e.dirX, e.dirZ);
        break;
      }
      case 'blocked': case 'parried': {
        // Sparks burst where the two blades meet, across the line between the fighters.
        const f = this.sim.actor(e.attacker), h = this.sim.actor(e.target), me = v(e.target), id = e.type === 'parried' ? 'parry' : e.shield ? 'shield' : 'block'; if (!f || !h || !me) break;
        const n = dist2D(f.pos, h.pos) || 1, dx = (h.pos.x - f.pos.x) / n, dz = (h.pos.z - f.pos.z) / n, at = { x: me.base.x * 0.5 + me.tip.x * 0.5, y: me.base.y * 0.5 + me.tip.y * 0.5, z: me.base.z * 0.5 + me.tip.z * 0.5 };
        if (id === 'shield') Object.assign(at, me instanceof AshboundView ? me.face : e.at);
        else if (Math.hypot(at.x - e.at.x, at.y - e.at.y, at.z - e.at.z) > 0.9) Object.assign(at, e.at);
        this.impact(id, at, { x: dz * 0.5, y: 0.5, z: -dx * 0.5 }, id === 'shield' ? me : undefined, 0xffc878); me.animator.jolt(IMPACT[id].jolt, dx, dz);
        if (id === 'parry') this.flares.spawn('ring', { ...at, y: h.pos.y }, 2.6, 0.32, [1.6, 1.0, 0.45]);
        break;
      }
      case 'guardBreak': { const t = v(e.actor); if (t) { const p = { x: t.tip.x, y: t.base.y, z: t.tip.z }; this.impact('guardBreak', p, { x: 0, y: 0.6, z: 0 }, t); t.animator.jolt(1.2, 0, 1); } break; }
      case 'postureBreak': this.impact('postureBreak', e.at, { x: 0, y: 0.4, z: 0 }, v(e.actor), 0xff8a30); this.flares.spawn('ring', { ...e.at, y: e.at.y - 1.1 }, 4.5, 0.45, HOT); break;
      case 'executeImpact': this.impact(e.final ? 'finalBlow' : 'execute', e.at, { x: 0, y: 0.5, z: 0 }, v(e.target), 0xff8a38); if (e.final) this.flares.spawn('ring', { ...e.at, y: e.at.y - 1 }, 14, 0.9, HOT); break;
      case 'death': if (v(e.actor) instanceof AshboundView) P.burst({ at: { ...e.at, y: e.at.y + 1.2 }, n: 34, color: 0xff3010, intensity: 2.8, speed: [0.4, 2.6], size: [0.012, 0.034], life: [0.7, 1.9], glow: 1, gravity: -1.1, drag: 1.6, jitter: 0.5 });
        P.burst({ at: { ...e.at, y: e.at.y + 0.6 }, n: 36, color: 0x4b4541, speed: [0.3, 1.6], size: [0.3, 0.7], life: [1, 2.4], glow: 0, gravity: -0.5, jitter: 1, grow: 1.4 }); break;
      case 'shock': this.impact('shock', { ...e.at, y: e.at.y + 0.1 }, { x: 0, y: 0.6, z: 0 }); P.burst({ at: { ...e.at, y: e.at.y + 0.15 }, n: 46, color: 0x5d5048, speed: [2.5, 7], size: [0.5, 1.1], life: [0.5, 1.2], glow: 0, gravity: -0.2, spread: 1, dir: { x: 0, y: 0.15, z: 0 }, drag: 3.6, grow: 1.6 });
        P.burst({ at: { ...e.at, y: e.at.y + 0.2 }, n: 40, color: 0xff6a20, intensity: 2.6, speed: [3, 10], size: [0.016, 0.034], life: [0.3, 0.8], glow: 1, gravity: 11, dir: { x: 0, y: 0.8, z: 0 }, streak: 6 }); this.flares.spawn('ring', e.at, e.radius * 2.3, 0.5, e.actor === this.sim.hero.id ? [2.6, 1.5, 0.45] : HOT); break;
      case 'land': { const h = this.sim.hero.pos; P.burst({ at: { x: h.x, y: h.y + 0.1, z: h.z }, n: e.hard ? 22 : IMPACT.land.dust, color: 0x5d5249, speed: [0.8, 2.6], size: [0.2, 0.5], life: [0.35, 0.8], glow: 0, gravity: -0.2, dir: { x: 0, y: 0.1, z: 0 }, drag: 3.5, grow: 1.5 }); break; }
      case 'glow': this.goldT = 9; break;
      case 'surge': { const h = this.sim.hero.pos; this.goldT = 4.5; this.flares.spawn('ring', h, 14, 1.3, [2.4, 1.5, 0.5]); this.flares.spawn('ring', h, 6, 0.7, [3, 2, 0.8]); P.burst({ at: { x: h.x, y: h.y + 1.6, z: h.z }, n: 320, color: 0xffb040, intensity: 3.2, speed: [1, 8], size: [0.03, 0.085], life: [0.8, 2.6], glow: 1, gravity: -0.9, drag: 1.6, jitter: 0.7 }); break; }
      case 'barrier': { const w = this.sim.level.barriers.find((x) => x.id === e.id)!; if (w.look === 'bridge') { setTimeout(() => { for (let k = -1; k <= 1; k++) this.puff({ x: w.x + k, y: w.y, z: w.z + w.d! / 2 }, 12, 1.3); }, 950); break; } const gold = w.look === 'thorns'; for (let k = 0; k < 7; k++) P.burst({ at: { x: w.x + (k / 6 - 0.5) * w.w, y: w.y + 0.6 + (k % 3) * 0.7, z: w.z }, n: gold ? 46 : 16, color: gold ? 0xffb04a : 0xff3a14, intensity: gold ? 2.6 : 1.6, speed: [0.4, 3.2], size: [0.018, 0.05], life: [0.8, 2.4], glow: 1, gravity: -1.3, dir: { x: 0, y: 1, z: 0 }, spread: 0.9, drag: 1.4, jitter: 0.7 }); break; }
      case 'targetHit': P.burst({ at: e.at, n: 16, color: 0x8a5f34, speed: [1, 4.5], size: [0.03, 0.09], life: [0.5, 1.1], glow: 0, gravity: 11, spread: 1, drag: 0.8 }); P.burst({ at: e.at, n: 12, color: 0x8c8274, speed: [0.4, 1.6], size: [0.12, 0.3], life: [0.4, 0.9], glow: 0, gravity: 0.4, drag: 3, grow: 1.5 }); break;
      case 'stone': this.ways.throwStone(e.from, e.at, e.time); break;
      case 'stoneLand': this.puff(e.at, 6, 0.6); break;
      case 'ability': { const h = this.sim.hero.pos; if (e.id === 'ancestralWrath') { if (e.phase === 'peak') this.wrath.cast(ATTACKS.wrath, h, this.sim.hero.yaw); break; } if (e.phase === 'peak') { this.flares.spawn('ring', h, 9, 0.8, [2.4, 1.5, 0.5]); P.burst({ at: { x: h.x, y: h.y + 1, z: h.z }, n: 130, color: 0xffc05a, intensity: 2.6, speed: [1, 7], size: [0.018, 0.045], life: [0.5, 1.6], glow: 1, gravity: -1.5, drag: 2.2, jitter: 0.6 }); } break; }
      case 'phase': P.burst({ at: { ...e.at, y: e.at.y + 1.2 }, n: 240, color: 0xff5a18, intensity: 3.2, speed: [3, 14], size: [0.03, 0.09], life: [0.5, 1.6], glow: 1, gravity: 2 }); this.flares.spawn('ring', e.at, 13, 0.8, RED); { const t = v(e.actor); if (t) { t.uniforms.uCrack.value = 1.5; t.uniforms.uFlash.value = 1.2; } } break;
      case 'resurrect': {
        if (e.part === 'falls') { this.puff(e.at, 26, 1.3); break; } if (e.part !== 'bursts') break;
        P.burst({ at: { ...e.at, y: e.at.y + 1.1 }, n: 90, color: 0x17110f, speed: [2.5, 8], size: [0.35, 0.9], life: [0.7, 1.7], glow: 0, gravity: -0.3, drag: 2.2, grow: 1.6 }); P.burst({ at: { ...e.at, y: e.at.y + 1.3 }, n: 150, color: 0xff3a14, intensity: 2.6, speed: [2, 9], size: [0.014, 0.04], life: [0.6, 1.7], glow: 1, gravity: 1, drag: 1.4 });
        this.flares.spawn('ring', e.at, 12, 0.9, RED); break;
      }
      case 'perfectDodge': { const h = this.sim.hero.pos; this.flares.spawn('ring', h, e.slowed ? 4.2 : 2.6, 0.5, [0.75, 0.68, 0.56]); P.burst({ at: { x: h.x, y: h.y + 1, z: h.z }, n: 26, color: 0xcfd8ff, intensity: 1.6, speed: [0.5, 3], size: [0.02, 0.05], life: [0.4, 1], glow: 1, gravity: -1, jitter: 0.9 }); break; }
      case 'takedownImpact': this.impact('takedown', e.at, { x: 0, y: 0.3, z: 0 }, v(e.target)); break;
      case 'arrowStuck': P.burst({ at: e.at, n: 9, color: 0x6b6058, speed: [0.4, 2], size: [0.05, 0.16], life: [0.3, 0.8], glow: 0, gravity: 1.5, drag: 3, grow: 1.2 }); break;
      case 'armed': { for (const i of this.sim.level.interactables) if (i.from && i.gives === e.arm && this.sim.progress.taken.has(i.id)) { const a = this.sim.actors.find((x) => x.brain?.spawn.id === i.from), w = a && v(a.id); if (w instanceof AshboundView) w.weapon.show(false); } this.pickups.sync(this.sim); break; }
      case 'dodge': { const h = this.sim.hero.pos; P.burst({ at: { x: h.x, y: h.y + 0.12, z: h.z }, n: 10, color: 0x5d5249, speed: [0.5, 1.8], size: [0.25, 0.5], life: [0.35, 0.8], glow: 0, gravity: -0.2, jitter: 0.5, grow: 1.5 }); break; }
      case 'heal': { const h = this.sim.hero.pos; P.burst({ at: { x: h.x, y: h.y + 0.9, z: h.z }, n: 46, color: 0xffb257, intensity: 2, speed: [0.2, 1.1], size: [0.02, 0.05], life: [0.7, 1.6], glow: 1, gravity: -1.6, jitter: 1.1 }); break; }
      case 'checkpoint': if (e.rest) { const f = this.flameList[this.shrineFlame]; this.flames.setSize(this.shrineFlame, 1.0); f.size = 1.0; P.burst({ at: f, n: 110, color: 0xffa040, intensity: 2.6, speed: [0.5, 4], size: [0.02, 0.06], life: [0.8, 2.2], glow: 1, gravity: -1.2, dir: { x: 0, y: 0.8, z: 0 } }); } break;
      case 'gate': { const g = this.sim.level.gate; if (e.phase === 'start') for (let i = -2; i <= 2; i++) P.burst({ at: { x: g.x + i, y: this.gateY - g.height / 2 + 0.2, z: g.z + 0.9 }, n: 14, color: 0x6a594c, speed: [0.2, 1], size: [0.4, 0.9], life: [1.2, 2.8], glow: 0, gravity: 1.4, jitter: 0.6, grow: 1.2 }); break; }
      case 'respawn': this.sync(); this.pickups.sync(this.sim); for (const c of this.views.values()) c.resetCloth(); break;
    }
  }

  /** Darkens the ground under a body, and under each of Ade's feet. */
  private ground(a: Actor, v: ActorView) {
    if (a.state.name === 'dead' && v.dissolve > 0.4) return; const on = a.grounded && a.state.name !== 'traverse', y = on ? a.pos.y - 0.03 : this.sim.physics.groundBelow({ x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z }, 5) ?? a.pos.y - 9, p = v.root.position, r = a.radius;
    const down = a.state.name === 'dead' || a.state.name === 'knockdown'; this.contact.add(p, y, r * (down ? 2.6 : 1.9), r * (down ? 2.6 : 1.7), a.yaw, CONTACT.body, Math.max(0, a.pos.y - 0.03 - y));
    if (v.soles && on && dist2D(a.pos, this.sim.hero.pos) < 14) for (const f of v.soles()) this.contact.add(f, f.ground, 0.15, 0.27, a.yaw, CONTACT.sole, f.rise);
  }

  update(dt: number, alpha: number, cam: PerspectiveCamera, viewportH: number, gameDt: number) {
    this.t += dt; const t = this.t, { sim } = this, h = sim.hero;
    this.wind.set(A.wind[0], t * 2.2, A.wind[1]);
    this.sync(); this.contact.begin();
    for (const a of sim.actors) {
      const v = this.views.get(a.id)!, near = a === h || dist2D(a.pos, sim.cutscene ? cam.position : h.pos) < 48;
      v.root.visible = near; v.worldParts.visible = near;
      if (!near) continue;
      // Enemies live in bent time; Ade does not.
      const own = a === h ? gameDt : gameDt * sim.clock.world; v.update(a, sim, own, alpha, this.wind, a === h); this.ground(a, v); v.setShadow(a === h || dist2D(a.pos, h.pos) < A.shadow.extent + 4);
      if (v instanceof AshboundView) this.ashbound(a, v, own);
      const s = a.state, atk = s.name === 'attack' ? s.attack! : null;
      const on = atk ? s.t > atk.windup * 0.72 && s.t < atk.windup + atk.active + 0.05 : s.name === 'execute' && s.t > 0.72 && s.t < 0.95;
      const tr = this.trails.get(a.id)!, steel = a !== h || ARSENAL[sim.player.weapon].blade;
      if (a === h) { const might = (atk && atk.reaction !== 'light') || s.name === 'execute' || sim.player.focus > 0; if (on) { tr.color.setRGB(...((sim.player.awakened ? TRAILS.awake : might ? TRAILS.gold : TRAILS.steel) as RGB)); tr.fade = sim.player.awakened ? (might ? TRAILS.fade.awakeHeavy : TRAILS.fade.awake) : might ? TRAILS.fade.gold : TRAILS.fade.steel; } }
      else tr.color.setRGB(...((atk && !atk.blockable ? TRAILS.perilous : TRAILS.enemy) as RGB));
      if (a === h && on && steel && atk && atk.reaction !== 'light' && !sim.frozen) this.particles.burst({ at: v.tip, n: 1, color: 0xffc05a, intensity: 2, speed: [0.1, 0.8], size: [0.012, 0.026], life: [0.3, 0.8], glow: 1, gravity: -0.4, jitter: 0.16 });
      if (a === h && sim.player.awakened && Math.random() < gameDt * (s.ability && s.t < atk!.windup ? 130 : atk ? 14 : sim.inCombat ? 4 : 1.5)) { const u = Math.random(); this.particles.burst({ at: { x: v.base.x + (v.tip.x - v.base.x) * u, y: v.base.y + (v.tip.y - v.base.y) * u, z: v.base.z + (v.tip.z - v.base.z) * u }, n: 1, color: 0xffb84a, intensity: 2.2, speed: [0.05, 0.4], size: [0.012, 0.028], life: [0.5, 1.2], glow: 1, gravity: -1, jitter: 0.05 }); }
      tr.update(sim.frozen ? 0 : own, v.base, v.tip, on && steel);
      if (a.brain && atk) {
        // Tells: perilous attacks burn red for the whole windup; the rest flash steel just before they land.
        const left = atk.windup - s.t, u = v.uniforms;
        if (!atk.blockable) { u.uTellColor.value.setRGB(4, 0.2, 0.08); u.uTell.value = left > 0 ? 1.0 + 0.5 * Math.sin(t * 24) : 0; } else u.uTell.value *= Math.exp(-10 * dt);
        if (!this.glinted.has(s) && (atk.blockable ? left < 0.3 : s.t > 0.05)) { this.glinted.add(s); this.flares.spawn('glint', v.tip, atk.blockable ? 0.95 : 2.4, atk.blockable ? 0.22 : 0.45, atk.blockable ? PALE : RED); this.onGlint?.(!atk.blockable); if (atk.blockable) { u.uTellColor.value.setRGB(2, 1.7, 1.3); u.uTell.value = 0.8; } }
      } else if (a.brain) v.uniforms.uTell.value *= Math.exp(-10 * dt);
      if ((a.brain?.def.kind === 'guardian' || a.brain?.def.kind === 'general') && a.brain.phase > 0 && a.state.name !== 'dead' && Math.random() < dt * 26) this.particles.burst({ at: { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z }, n: 1, color: 0xff6a20, intensity: 2.4, speed: [0.1, 0.7], size: [0.02, 0.05], life: [0.8, 1.6], glow: 1, gravity: -1.4, jitter: 1 });
      // His second life: ash hangs round him and climbs, dark before it is bright, and the light in his cracks will not settle.
      if (a.brain && a.state.name !== 'dead' && risen(a.brain)) {
        const s0 = a.state, filling = s0.name === 'phaseShift' && s0.variant === RISING, pull = filling && s0.t > RESURRECTION.fill[0] - 0.4 && s0.t < RESURRECTION.burst;
        for (let n = Math.floor(dt * (pull ? 190 : 130) + Math.random()); n-- > 0;) {
          const w = Math.random() * Math.PI * 2, out = pull ? 2.9 : 0.7 + Math.random() * 0.6, smoke = Math.random() < 0.42, at = { x: a.pos.x + Math.sin(w) * out, y: a.pos.y + 0.15 + Math.random() * (pull ? 0.7 : 2.6), z: a.pos.z + Math.cos(w) * out }, dir = pull ? { dir: { x: -Math.sin(w + 0.5), y: 0.45, z: -Math.cos(w + 0.5) }, spread: 0.12 } : {};
          if (smoke) this.particles.burst({ at, n: 1, color: 0x120e0d, speed: pull ? [2, 3] : [0.1, 0.4], size: [0.4, 0.85], life: [0.8, 1.5], glow: pull ? 0 : -0.35, gravity: -0.7, drag: 0.9, grow: 1.1, jitter: 0.15, ...dir });
          else if (Math.random() < 0.4) this.particles.burst({ at, n: 1, color: 0xff3a14, intensity: 2, speed: pull ? [2.2, 3.4] : [0.2, 0.8], size: [0.02, 0.045], life: [0.9, 1.8], glow: 0.9, gravity: -0.8, drag: 0.8, jitter: 0.25, ...dir });
          else this.particles.burst({ at, n: 1, color: 0x4a423d, speed: pull ? [2.2, 3.4] : [0.2, 0.8], size: [0.03, 0.07], life: [0.9, 2], glow: -1.2, gravity: -0.55, drag: 0.8, jitter: 0.25, ...dir });
        }
        if (v.uniforms.uCrack) v.uniforms.uCrack.value = Math.max(v.uniforms.uCrack.value, filling ? 0.3 + 1.2 * Math.min(1, s0.t / RESURRECTION.burst) : 1.05 + 0.3 * Math.sin(t * 2.1));
      }
      if (v.dissolve > 0.02 && v.dissolve < 0.95 && Math.random() < dt * 50) this.particles.burst({ at: { x: a.pos.x, y: a.pos.y + 0.5, z: a.pos.z }, n: 2, color: 0xff7a30, intensity: 2, speed: [0.1, 0.8], size: [0.015, 0.045], life: [0.8, 2], glow: 1, gravity: -1.2, jitter: 1.1 });
    }

    this.contact.end();
    const front = this.wrath.update(gameDt); if (front !== null) for (let i = 0; i < 3; i++) { const u = (Math.random() * 2 - 1) * ATTACKS.wrath.arc * 0.9, y = this.wrath.mesh.rotation.y + u, o = this.wrath.mesh.position, at = { x: o.x + Math.sin(y) * front, y: o.y - 0.95, z: o.z + Math.cos(y) * front }; this.puff(at, 2, 0.9); this.particles.burst({ at: { ...at, y: o.y + u * 0.3 }, n: 3, color: 0xffc05a, intensity: 2.6, speed: [0.5, 4], size: [0.012, 0.03], life: [0.3, 1], glow: 1, gravity: 0.6, drag: 2, dir: { x: Math.sin(y), y: 0.4, z: Math.cos(y) }, jitter: 0.25 }); }
    this.arrows.update(sim, this.views, alpha, (at, dir) => { if (!sim.frozen) this.particles.burst({ at, n: 1, color: 0xb9b2a6, intensity: 0.7, speed: [0, 0.05], size: [0.012, 0.02], life: [0.08, 0.16], glow: 0.6, dir, streak: 0 }); });
    if ((this.glimmer -= dt) < 0 && !sim.cutscene) { this.glimmer = 0.32; for (const p of this.pickups.waiting(sim)) if (dist2D(p, h.pos) < 22) this.particles.burst({ at: p, n: p.great ? 3 : 1, color: 0xffcf86, intensity: p.great ? 2 : 1.5, speed: [0.05, 0.3], size: [0.012, 0.026], life: [0.8, 1.7], glow: 1, gravity: -0.35, jitter: p.great ? 0.9 : 0.5 }); }

    // Shadows cover the ground around Ade, snapped to texels so edges do not crawl.
    if (PHONE && this.gl) { const m = this.gl.shadowMap; m.autoUpdate = false; if (this.turn++ % LITE.shadowEvery === 0) m.needsUpdate = true; }
    const e = EXTENT, texel = (e * 2) / this.sun.shadow.mapSize.x, f = this.sun.target.position, fx = cam.position.x * 0.35 + h.pos.x * 0.65, fz = cam.position.z * 0.35 + h.pos.z * 0.65;
    f.set(Math.round(fx / texel) * texel, h.pos.y, Math.round(fz / texel) * texel - 6);
    if (sim.cutscene || !h) f.set(cam.position.x, cam.position.y - 1, cam.position.z - 10);
    this.sun.position.copy(f).addScaledVector(SUN, 55);
    this.fill.position.copy(cam.position).add({ x: 0, y: 3, z: 0 } as Vector3); cam.getWorldDirection(this.fill.target.position).add(cam.position);

    // Four lamps follow the nearest flames. The count never changes, so shaders never recompile mid-fight.
    const fl = this.flameList.map((q, i) => ({ i, d: Math.hypot(q.x - f.x, q.z - f.z) })).sort((p, q) => p.d - q.d);
    this.lamps.forEach((l, i) => { const q = this.flameList[fl[i].i]; l.position.set(q.x, q.y + 0.5 + q.size * 0.9, q.z); l.intensity = A.fire.strength * q.size * (0.16 + 0.84 * Math.min(1, fl[i].d / 6) ** 1.3) * (0.85 + 0.1 * Math.sin(t * 11 + i * 2) + 0.08 * Math.sin(t * 23.7 + i)) * Math.max(0, 1 - fl[i].d / 34); });
    if ((this.smokeT -= dt) < 0) {
      this.smokeT = 0.16;
      for (const q of fl.slice(0, 4)) { const s = this.flameList[q.i]; if (q.d > 40) continue;
        this.particles.burst({ at: { x: s.x, y: s.y + s.size * 1.6, z: s.z }, n: 1, color: 0x57524e, speed: [0.3, 0.8], size: [0.4 * s.size + 0.15, 0.8 * s.size + 0.15], life: [2, 4], glow: 0, gravity: -0.35, dir: { x: 0.5, y: 1, z: 0.2 }, spread: 0.2, drag: 0.4, grow: 2.4 });
        if (Math.random() < 0.6) this.particles.burst({ at: { x: s.x, y: s.y + 0.3, z: s.z }, n: 1, color: 0xff7a30, intensity: 2.6, speed: [0.5, 1.6], size: [0.015, 0.035], life: [1, 2.4], glow: 1, gravity: -0.7, dir: { x: 0.3, y: 1, z: 0.1 }, spread: 0.4, drag: 0.7, jitter: 0.3 });
      }
    }

    const mood = this.weather.update(dt, sim.cutscene ? cam.position.z : h.pos.z); this.fog.density = A.fog.density * mood.fog * (1 + this.weather.rain * 0.3); this.fog.color.setRGB(A.fog.near[0] * mood.tint[0], A.fog.near[1] * mood.tint[1], A.fog.near[2] * mood.tint[2]); this.sun.intensity = A.sunIntensity * mood.light; this.hemi.intensity = A.fillIntensity * (0.5 + 0.5 * mood.light); this.sun.color.set(A.sunColor).multiply(this.tint.setRGB(...mood.tint));
    const M = SCENE_MOODS[this.scene], env = this.root.parent as Scene | null; this.weather.hold = M ? M.rain : null; this.ash.points.visible = !M || M.ash > 0;
    if (M) { this.weather.rain = M.rain; this.fog.density = A.fog.density * M.thick; this.fog.color.setRGB(A.fog.near[0] * M.fog[0], A.fog.near[1] * M.fog[1], A.fog.near[2] * M.fog[2]); this.sun.intensity = M.sun; this.sun.color.set(M.sunColor); this.hemi.intensity = A.fillIntensity * M.fill; this.hemi.color.set(M.fillColor); SKY.value.fromArray(M.sky as unknown as number[]); } else { this.hemi.color.set(A.skyFill); SKY.value.setScalar(1); }
    if (env) env.environmentIntensity = M ? 0.95 * M.fill : 0.95;
    this.goldT = Math.max(0, this.goldT - dt); this.gold.intensity += ((this.goldT > 0 ? 7 : 0) - this.gold.intensity) * Math.min(1, dt * 2.6); this.gold.position.set(h.pos.x + Math.sin(h.yaw) * 0.6, h.pos.y + 1.7, h.pos.z + Math.cos(h.yaw) * 0.6);
    // One lamp on a phone: it fades between flames instead of jumping, and turns to gold when he is blessed.
    if (PHONE) { const l = this.lamps[0]; if (this.gold.intensity > 0.3) { l.position.copy(this.gold.position); l.intensity = this.gold.intensity; } else if (fl.length > 1) l.intensity *= Math.min(1, (fl[1].d - fl[0].d) / 2.5); }
    if (this.goldT > 0 && Math.random() < dt * 40) this.particles.burst({ at: { x: h.pos.x, y: h.pos.y + 0.1 + Math.random() * 1.6, z: h.pos.z }, n: 2, color: 0xffc05a, intensity: 2.8, speed: [0.2, 1], size: [0.022, 0.055], life: [0.8, 1.9], glow: 1, gravity: -1.1, dir: { x: 0, y: 1, z: 0 }, spread: 0.6, drag: 1, jitter: 0.9 });

    const px = viewportH / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.gate.position.y = this.gateY - sim.progress.gate * sim.level.gate.height * 1.02 + (sim.progress.gateMoving ? Math.sin(t * 50) * 0.008 : 0);
    this.ways.update(sim, t, gameDt); for (const m of this.statics) { const q = m.geometry.boundingSphere!; m.visible = Math.hypot(q.center.x - cam.position.x, q.center.z - cam.position.z) - q.radius < (PHONE ? LITE.statics : 170); } this.sky.update(t); this.vista.update(t, cam.position.z); this.leaves.update(t); this.grass.update(t, cam.position.z); this.assets.update(cam, dt); this.water.update(t); this.flames.update(t);
    this.ash.update(t, px); const slow = gameDt * sim.clock.world; this.particles.update(slow, px); this.flares.update(gameDt, cam);
  }
}
