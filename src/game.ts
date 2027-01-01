import { HalfFloatType, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { GameAudio } from './audio/audio';
import { skyEnvironment } from './render/world/backdrop';
import { HINTS, LINES, LORE, NAME_CARDS, type Line } from './config/story';
import { PLAYER } from './config/tuning';
import { Input } from './input/input';
import { FALLEN_HOMELAND } from './level/fallenHomeland';
import { CameraRig } from './render/cameraRig';
import { loadAllClips } from './render/character/glb/clipLibrary';
import { loadEnvironment } from './render/world/assets';
import { loadSurfaces } from './render/world/materials';
import { loadHero } from './render/character/native/heroModel';
import { loadAshbound } from './render/character/native/ashboundModel';
import { loadModels } from './render/character/glb/model';
import { Stage } from './render/stage';
import { Bot } from './sim/bot';
import { DRILLS, Training, trainingLevel } from './sim/training';
import { DebugLines } from './render/debugLines';
import { WEAPONS, type SocketSpec } from './config/weapons';
import { HeroView } from './render/character/native/HeroView';
import { hitImpact } from './config/impact';
import { alive } from './sim/combat';
import { engaged, inCover } from './sim/enemy';
import { ARMS, ARSENAL } from './config/arsenal';
import { dist2D } from './sim/math';
import { aimTarget, lockTarget } from './sim/targeting';
import { Simulation } from './sim/simulation';
import type { ScoreId } from './config/score';
import { TEMPORARY_VOICE, VOICE } from './config/voice';
import type { Actor, SimEvent } from './sim/types';
import { setUi, useUi, type UiState } from './state/store';

const v = new Vector3();
const ui = () => useUi.getState();

/** Conducts a frame: device input -> simulation -> events -> picture, sound and interface. */
export class Game {
  readonly audio = new GameAudio();
  sim!: Simulation; stage!: Stage; input!: Input; rig!: CameraRig;
  overlay: HTMLDivElement | null = null;
  /** The read-out writes here directly, so it costs the interface nothing. */
  readout: HTMLPreElement | null = null;
  training: Training | null = null; private story: Simulation | null = null; private lines = new DebugLines(); private gl!: WebGLRenderer; private readT = 0; private frameMs = 0; private storyObjective = '';
  bot: Bot | null = null;
  private queue: Line[] = []; private lineT = 0; private lineId = 0;
  private timers: { t: number; f: () => void }[] = [];
  private bars: HTMLDivElement[] = []; private dot: HTMLDivElement | null = null;
  private slowT = 0; private advised = false; private fpsT = 0; private fpsN = 0; private ready = false; private wantRespawn = false;
  private onFoe = false; private hurtFrom: { x: number; z: number } | null = null; private hurtT = 0; private marks!: { reticle: HTMLDivElement; hurt: HTMLDivElement; eyes: HTMLDivElement[] };
  private hintsSeen = new Set<string>();

  async load(scene: Scene, gl: WebGLRenderer, cam: PerspectiveCamera) {
    void this.audio.preload();
    const pause = () => new Promise<void>((r) => setTimeout(r, 16));
    setUi({ loadingText: 'Reading the land', progress: 0.05 }); await pause();
    this.sim = await Simulation.create(FALLEN_HOMELAND, (Math.random() * 1e9) | 0);
    this.stage = new Stage(this.sim);
    const official = Promise.all([loadHero(gl), loadAshbound(gl)]);
    await Promise.all([loadSurfaces(), loadEnvironment(gl), official.then(([h, s]) => loadModels(gl, (u) => setUi({ loadingText: 'Calling the exile', progress: 0.05 + 0.1 * u }), [...(h ? [] : ['ade' as const]), ...(s ? [] : ['soldier' as const]), 'brute', 'guardian'])), loadAllClips()]);
    const steps = this.stage.steps(scene, gl);
    for (const [i, [text, run]] of steps.entries()) { setUi({ loadingText: text, progress: 0.15 + (0.65 * i) / steps.length }); await pause(); run(); }
    scene.add(this.stage.root, this.lines.lines); this.gl = gl; gl.info.autoReset = false; this.stage.setQuality(ui().quality);
    useUi.subscribe((a, b) => { if (a.quality !== b.quality) this.stage.setQuality(a.quality); });
    // A browser may take the graphics card away (too many heavy tabs, the computer sleeping). Hold the game until it comes back, and remake the one light that only ever lived on the card.
    gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.pause(); this.toast('The browser took the picture away. Waiting for it to come back'); });
    gl.domElement.addEventListener('webglcontextrestored', () => { scene.environment = skyEnvironment(gl); this.toast('The picture is back. Setting Graphics to Performance helps if this repeats'); });
    this.input = new Input(gl.domElement); this.rig = new CameraRig(cam);
    this.input.onPause = () => (ui().bench ? this.bench(false) : this.pause());
    this.input.onTool = (t) => (t === 'debug' ? setUi({ debug: !ui().debug }) : this.training && this.bench(!ui().bench));
    this.stage.onStep = (a, sp) => { if (dist2D(a.pos, this.sim.hero.pos) < 16 && ui().screen === 'playing') this.hear(a.pos, a === this.sim.hero, () => { this.audio.step(a.kind === 'brute', sp > 3, this.stage.groundAt(a.pos), a === this.sim.hero); if (a.kind === 'soldier' && sp > 2.4) this.audio.mail(); }); if (a.kind === 'brute' && dist2D(a.pos, this.sim.hero.pos) < 9) this.rig.shake(0.12 * ui().shake); };
    this.stage.weather.onThunder = (n) => { if (ui().screen !== 'paused') this.audio.thunder(n); };
    this.stage.onFall = (a) => this.hear(a.pos, false, () => this.audio.fallen());
    this.stage.onGlint = (p) => this.audio.glint(p);
    // Compile every shader and upload every texture now. Nothing is allowed to do that mid-fight.
    setUi({ loadingText: 'Tempering the blade', progress: 0.85 }); await pause();
    this.rig.title(0); this.stage.update(0.001, 1, cam, gl.domElement.height, 0);
    const hidden: { visible: boolean }[] = [];
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    // Same kind of target as the effect chain uses, otherwise three would build a second set of shaders later.
    const target = new WebGLRenderTarget(64, 36, { type: HalfFloatType });
    gl.setRenderTarget(target);
    await gl.compileAsync(scene, cam).catch(() => undefined);
    gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(null); target.dispose();
    hidden.forEach((o) => { o.visible = false; });
    this.ready = true;
    setUi({ progress: 1, screen: 'title' });
  }

  // ---- Screens ----
  begin() {
    this.audio.start(); this.audio.learn(Object.keys(VOICE));
    this.audio.start(); this.audio.setVolume(ui().volume); this.audio.setMusic(ui().music); this.audio.ui(); this.input.capture();
    setUi({ screen: 'playing' }); this.input.enabled = true; this.enterWorld();
  }
  // ---- Training ground: the same rules and the same place, with drills instead of a story ----
  async train(trial = false) {
    if (this.training) { if (trial) this.trial(); return; } this.audio.start(); this.audio.setVolume(ui().volume); this.audio.setMusic(ui().music); this.audio.ui();
    const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND), 7); this.story = this.sim; this.storyObjective = ui().objective; this.quiet();
    this.sim = sim; this.training = new Training(sim); this.stage.show(sim); this.applyDrills();
    setUi({ screen: 'playing', training: true, objective: '', debug: false, bench: false }); this.take();
    if (!trial) setUi({ hint: HINTS.training }); this.after(12, () => { if (ui().hint === HINTS.training) setUi({ hint: null }); }); if (trial) this.trial();
  }
  leaveTraining() {
    if (!this.training || !this.story) return; const old = this.sim, title = !this.begun; this.quiet(); this.sim = this.story; this.story = null; this.training = null; this.stage.show(this.sim); old.dispose();
    setUi({ training: false, bench: false, lines: false, debug: false, objective: this.storyObjective }); this.input.free = false; this.lines.lines.visible = false;
    if (title) { this.input.release(); this.input.enabled = false; this.audio.setPaused(false); setUi({ screen: 'title' }); } else { this.take(); this.pause(); }
  }
  private begun = false;
  /** Nothing said, slowed or half finished may cross from one run into the other. */
  private quiet() { this.sim.clock.settle(); this.audio.setBend(0); this.timers = []; this.queue = []; this.lineT = 0; setUi({ subtitle: null, place: null, hint: null, nameCard: null, toast: null, boss: null, prompt: null, letterbox: false, hurt: 0 }); }
  private take() { this.input.enabled = true; this.input.free = false; this.input.capture(); this.input.yaw = this.sim.hero.yaw; this.input.pitch = 0.12; this.rig.snap(this.sim); this.audio.setPaused(false); }
  /** Opens or closes the practice panel. The fight goes on; the pointer is let go so it can press buttons. */
  bench(on: boolean) { if (!this.training) return; setUi({ bench: on }); if (on) { this.input.release(); this.input.free = true; } else { this.input.free = false; this.input.capture(); } }
  setDrills(p: Partial<UiState['drills']>) { const d = { ...ui().drills, ...p }; if (p.kind && p.kind !== ui().drills.kind && d.drill && d.drill !== 'still') d.drill = DRILLS[p.kind][0]; setUi({ drills: d }); if (Object.keys(p).some((k) => k !== 'speed')) this.applyDrills(); }
  /** The Ashbound trial: one soldier, then two, three and five, fighting for real. */
  trial() { const d = { ...ui().drills, kind: 'soldier' as const, drill: null, endless: false, tireless: false, weakened: false, speed: 1 }; setUi({ drills: d, bench: false, debug: false, place: null }); if (ui().screen === 'paused') this.resume(); this.applyDrills(); this.training?.startTrial(); this.take(); }
  private applyDrills() { const { speed: _, ...d } = ui().drills; this.training?.set(d); }
  /** The sword's hold, live. Values go back into src/config/weapons.ts by hand. */
  get heroView() { const v = this.stage.hero(); return v instanceof HeroView ? v : null; }
  fitSword(s: SocketSpec) { this.heroView?.weapon.fit(s); }
  get swordSpec(): SocketSpec { const v = this.heroView; return WEAPONS[v ? v.weapon.id : 'oathkeeper'].hand; }

  private enterWorld() {
    this.begun = true;
    setUi({ dark: 1 });
    this.input.yaw = Math.PI; this.rig.snap(this.sim); this.input.read(0);
    this.sim.progress.playCutscene('opening');
  }
  pause() { if (ui().screen !== 'playing' || ui().lore) return; this.input.release(); this.input.enabled = false; this.audio.setPaused(true); this.sim.clock.settle(); this.audio.setBend(0); setUi({ screen: 'paused' }); }
  resume() { this.input.enabled = true; this.input.capture(); this.audio.setPaused(false); setUi({ screen: 'playing' }); }
  closeLore() { if (!ui().lore) return; this.audio.ui(); setUi({ lore: null }); this.input.enabled = true; this.input.capture(); }
  respawn() { if (!this.sim.canRespawn) { this.wantRespawn = this.sim.hero.state.name === 'dead'; return; } this.wantRespawn = false; this.sim.respawn(); this.rig.snap(this.sim); this.input.yaw = this.sim.hero.yaw; this.input.pitch = 0.12; this.input.enabled = true; this.input.capture(); setUi({ screen: 'playing', boss: null, hurt: 0 }); }

  private after(t: number, f: () => void) { this.timers.push({ t, f }); }
  /** Plays a cue from where it happened, relative to the way the camera looks. */
  private hear(at: { x: number; z: number }, mine: boolean, play: () => void) { const h = this.sim.hero.pos, dx = at.x - h.x, dz = at.z - h.z, d = Math.hypot(dx, dz), y = this.input.yaw; this.audio.from(d < 0.3 ? 0 : ((-Math.cos(y) * dx + Math.sin(y) * dz) / d) * Math.min(1, d / 2.5), d, mine, play); }
  private say(key: string) { this.queue.push(...LINES[key].map((l, i) => (i ? l : { ...l, voice: key }))); }
  /** One thing at a time: advice waits until the name of a place has gone. */
  private hint(key: string) { if (this.hintsSeen.has(key)) return; if (ui().place) { this.after(1, () => this.hint(key)); return; } this.hintsSeen.add(key); setUi({ hint: HINTS[key] }); const h = HINTS[key]; this.after(9, () => { if (ui().hint === h) setUi({ hint: null }); }); }

  /** What the music should be saying right now. */
  private mood(): ScoreId {
    const { sim } = this, s = ui(), cs = sim.cutscene; if (s.screen === 'title') return 'title'; if (s.screen === 'dead' || s.screen === 'ended' || this.training) return 'silent';
    if (cs?.def.id === 'opening') { const m = this.rig.scene.mood; return m === 'before' || m === 'fall' || m === 'waking' ? m : cs.t < 30 ? 'before' : 'vow'; } if (cs?.def.id === 'oathkeeper') return 'vow'; if (cs) return 'wary';
    if (sim.inCombat) return 'fight'; return sim.actors.some((a) => a.brain && alive(a) && a.brain.awareness > 0.25 && dist2D(a.pos, sim.hero.pos) < 24) ? 'wary' : 'explore';
  }

  // ---- Frame ----
  update(dt: number, cam: PerspectiveCamera, viewportH: number) {
    if (!this.ready) return;
    dt = Math.min(dt, 0.1);
    const { sim, rig, stage } = this, s = ui();
    this.fpsT += dt; this.fpsN++; if (this.fpsT > 0.5) {
      const fps = this.fpsN / this.fpsT; setUi({ fps: Math.round(fps) });
      // Never lowers sharpness by itself. It only tells the player where the setting is.
      this.slowT = fps < 42 && s.screen === 'playing' && !this.sim.cutscene ? this.slowT + this.fpsT : 0;
      if (this.slowT > 5 && !this.advised && s.quality === 'high') { this.advised = true; this.toast('Running slowly? Pause and set Graphics to Performance'); }
      this.fpsT = 0; this.fpsN = 0; }
    this.audio.setScore(this.mood()); this.audio.setRain(stage.weather.rain); this.audio.update(dt); this.audio.setFire(this.ready && s.screen !== 'title' ? stage.fireAt(sim.hero.pos) : 0);

    if (s.screen === 'title') { rig.title(dt); stage.update(dt, 1, cam, viewportH, dt); return; }
    const live = s.screen === 'playing' || s.screen === 'dead' || s.screen === 'ended';
    this.frameMs += (dt * 1000 - this.frameMs) * 0.05;
    if (!live || s.lore) { stage.update(dt, 1, cam, viewportH, 0); return; }

    const slow = (sim.hero.state.name === 'dead' ? 0.6 : 1) * (this.training ? s.drills.speed : 1);
    const input = this.input.read(dt); let alpha = 1;
    if (sim.player.weapon === 'bow') { const r = rig.aimPoint(sim); input.aim = r.at; this.onFoe = r.foe; }
    if (this.bot) { let left = Math.min(dt, 0.083); while (left > 0) { alpha = sim.advance(1 / 60, this.bot.next()); left -= 1 / 60; } if (!lockTarget(sim)) this.input.yaw += Math.atan2(Math.sin(sim.hero.yaw - this.input.yaw), Math.cos(sim.hero.yaw - this.input.yaw)) * Math.min(1, dt * 2); }
    else alpha = sim.advance(dt * slow, input);
    for (const e of sim.drain()) { this.onEvent(e); stage.onEvent(e); }
    if (this.sim.hero.state.name !== 'dead' && s.screen === 'dead') setUi({ screen: 'playing', hurt: 0 });

    if (this.wantRespawn) this.respawn();
    rig.update(dt, alpha, sim, this.input); stage.scene = rig.scene.mood; const cs = sim.cutscene; setUi({ dark: Math.round(rig.scene.dark * 50) / 50, skip: !!cs && cs.dur >= 12 && cs.asked > 0 && cs.t - cs.asked < 4 });
    // Effects and cloth share the game's sense of time, including slow motion.
    stage.update(dt, alpha, cam, viewportH, dt * sim.timeScale * (this.training ? slow : 1)); this.audio.setBend(1 - sim.clock.world);
    const hv = this.heroView; this.lines.lines.visible = s.lines && !!hv; if (s.lines && hv) this.lines.update(sim, hv, stage.views);
    if (s.debug) this.read(dt); this.gl.info.reset();
    this.words(dt);
    this.hud(dt, cam);
  }

  private words(dt: number) {
    for (const t of [...this.timers]) if ((t.t -= dt) <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t.f(); }
    this.lineT -= dt;
    if (this.lineT > 0) return;
    const l = this.queue.shift();
    if (l) { this.lineT = l.time; setUi({ subtitle: { who: l.who, text: l.text, id: ++this.lineId } }); if (l.voice) void this.audio.speak(l.voice, l.who === 'NARRATOR'); } else if (ui().subtitle) setUi({ subtitle: null });
  }

  private hud(dt: number, cam: PerspectiveCamera) {
    const { sim } = this, h = sim.hero, p = sim.player, boss = sim.actors.find((a) => a.brain?.def.phases && engaged(a) && alive(a));
    const pr = sim.progress.prompt();
    const cur = ui();
    const prompt = pr ? (cur.prompt?.text === pr.text && cur.prompt.blocked === !!pr.blocked ? cur.prompt : { text: pr.text, blocked: !!pr.blocked }) : null;
    setUi({
      hp: h.hp / h.maxHp, stamina: p.stamina / PLAYER.maxStamina, heals: p.heals, focus: p.focus > 0, exhausted: p.exhausted, prompt, weapon: p.weapon, owned: ARMS.filter((x) => p.owned.has(x)).join(), arrows: p.arrows, stance: p.crouching ? (inCover(sim) ? 'hidden' : 'low') : '', fighting: sim.inCombat, letterbox: !!sim.cutscene || h.state.name === 'execute', hurt: Math.max(0, cur.hurt - dt * 1.6),
      boss: boss && !sim.cutscene ? { name: boss.name, hp: boss.hp / boss.maxHp, posture: boss.posture / boss.maxPosture, phase: boss.brain!.phase, phases: boss.brain!.def.phases!.length } : null,
    });
    this.audio.setIntensity(sim.inCombat && h.state.name !== 'dead' ? (boss ? 1 : 0.7) : 0, !!boss);
    this.markers(cam, dt);
  }

  /** Floating enemy bars and the lock-on mark are moved directly; React never sees them. */
  private markers(cam: PerspectiveCamera, dt: number) {
    const o = this.overlay; if (!o) return;
    if (!this.dot) {
      this.dot = document.createElement('div'); this.dot.className = 'lock'; o.append(this.dot);
      for (let i = 0; i < 6; i++) { const b = document.createElement('div'); b.className = 'bar'; b.innerHTML = '<i></i><u></u>'; o.append(b); this.bars.push(b); }
      const el = (c: string, html = '') => { const d = document.createElement('div'); d.className = c; d.innerHTML = html; o.append(d); return d; };
      this.marks = { reticle: el('reticle', '<i></i><i></i><i></i><b></b>'), hurt: el('hurtdir'), eyes: Array.from({ length: 5 }, () => el('eye', '<svg viewBox="-12 -8 24 16"><path class="o" d="M-10 0Q0-9 10 0Q0 9-10 0Z"/><path class="f" pathLength="1" d="M-10 0Q0-9 10 0Q0 9-10 0Z"/><circle r="2.6"/></svg>')) };
    }
    const w = o.clientWidth, h = o.clientHeight, { sim } = this;
    const place = (el: HTMLElement, x: number, y: number, z: number) => { v.set(x, y, z).project(cam); if (v.z > 1) return false; el.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px)`; return true; };
    const hard = lockTarget(sim), t = sim.cutscene ? null : aimTarget(sim); this.dot.classList.toggle('soft', !hard);
    this.dot.style.opacity = t && sim.hero.state.name !== 'execute' && place(this.dot, t.pos.x, t.pos.y + t.height * 0.62, t.pos.z) ? '1' : '0';
    this.sight(cam, w, h, dt);
    const foes = sim.actors.filter((a) => a.brain && !a.brain.def.phases && alive(a) && engaged(a) && dist2D(a.pos, sim.hero.pos) < 18).slice(0, 6) as Actor[];
    this.bars.forEach((b, i) => {
      const e = foes[i]; if (!e || sim.cutscene || !place(b, e.pos.x, e.pos.y + e.height + 0.32, e.pos.z)) { b.style.opacity = '0'; return; }
      b.style.opacity = e.state.name === 'executed' ? '0' : '1'; b.classList.toggle('broken', e.state.name === 'broken');
      (b.children[0] as HTMLElement).style.setProperty('--v', String(Math.max(0, e.hp / e.maxHp))); (b.children[1] as HTMLElement).style.setProperty('--v', String(e.posture / e.maxPosture));
    });
  }

  /** The reticle, where the last blow came from, and who is starting to notice. */
  private sight(cam: PerspectiveCamera, w: number, h: number, dt: number) {
    const { sim } = this, { reticle, hurt, eyes } = this.marks, s = sim.hero.state, on = s.name === 'aim' && !sim.cutscene;
    reticle.style.opacity = on ? '1' : '0'; if (on) { const c = s.fired ? 0 : s.charge ?? 0; reticle.style.setProperty('--gap', `${(20 - 14 * c).toFixed(1)}px`); reticle.classList.toggle('full', c >= 1); reticle.classList.toggle('foe', this.onFoe); }
    this.hurtT = Math.max(0, this.hurtT - dt); hurt.style.opacity = String(Math.min(1, this.hurtT * 1.6)); const way = (x: number, z: number) => { const a = Math.atan2(x - sim.hero.pos.x, z - sim.hero.pos.z) - this.input.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    if (this.hurtT > 0 && this.hurtFrom) hurt.style.transform = `translate(${w / 2}px,${h / 2}px) rotate(${(-way(this.hurtFrom.x, this.hurtFrom.z)).toFixed(3)}rad)`;
    const wary = sim.cutscene ? [] : sim.actors.filter((a) => a.brain && alive(a) && !engaged(a) && a.brain.awareness > 0.04 && dist2D(a.pos, sim.hero.pos) < 26).sort((a, b) => b.brain!.awareness - a.brain!.awareness);
    eyes.forEach((el, i) => {
      const e = wary[i]; if (!e) { el.style.opacity = '0'; return; } const b = e.brain!; v.set(e.pos.x, e.pos.y + e.height + 0.3, e.pos.z).project(cam); let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      // Out of the picture, it waits on a ring around the middle, on the side he is on.
      if (v.z > 1 || x < 40 || x > w - 40 || y < 40 || y > h - 40) { const k = way(e.pos.x, e.pos.z), r = Math.min(w, h) * 0.36; x = w / 2 - Math.sin(k) * r; y = h / 2 - Math.cos(k) * r; }
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; el.style.opacity = '1'; el.style.setProperty('--v', String(Math.min(1, b.awareness))); el.classList.toggle('sure', b.mode === 'alerted'); el.classList.toggle('wary', b.mode === 'suspicious');
    });
  }

  /** Everything worth knowing about Ade at this instant. */
  private read(dt: number) {
    if (!this.readout || (this.readT -= dt) > 0) return; this.readT = 0.05;
    const { sim } = this, h = sim.hero, s = h.state, p = sim.player, a = s.attack, v = this.heroView?.debug, n = (x: number, d = 2) => x.toFixed(d), i = this.gl.info.render, foe = aimTarget(sim);
    const part = s.name === 'attack' ? (s.t < a!.windup ? `wind-up${s.charge ? ` (held ${n(s.charge)} s)` : ''}` : s.t < a!.windup + a!.active ? 'CUTTING' : 'recovery') : s.name === 'dodge' ? (s.t < PLAYER.dodge.perfectWindow ? 'perfect window' : 'committed') : s.name === 'block' ? (p.parryTimer > 0 ? 'PARRY WINDOW' : 'guard') : sim.inCombat ? 'ready' : 'at ease';
    const open = [p.riposte > 0 && `riposte ${n(p.riposte)}`, p.counter > 0 && `counter ${n(p.counter)}`, p.focus > 0 && `focus ${n(p.focus)}`, p.invuln > 0 && `untouchable ${n(p.invuln)}`].filter(Boolean).join(', ') || 'none';
    this.readout.textContent = [
      ['State', `${s.name}${a ? ` / ${a.id}` : ''}  ${n(s.t)}${Number.isFinite(s.dur) ? ` of ${n(s.dur)}` : ''} s`], ['Phase', part], ['Clip', v ? v.clip : 'older body'], ['Playback', v ? `${n(v.time)} of ${n(v.length)} s, blend ${Math.round(v.fade * 100)}%` : ''],
      ['Stamina', `${Math.round(p.stamina)} of ${PLAYER.maxStamina}${p.exhausted ? ', spent' : ''}`], ['Health', `${Math.round(h.hp)} of ${h.maxHp}`], ['Openings', open], ['Speed', `${n(Math.hypot(h.vx, h.vz), 1)} m/s${h.grounded ? '' : ', airborne'}`],
      ['Target', foe ? `${foe.name}, ${n(dist2D(foe.pos, h.pos), 1)} m, health ${Math.round(foe.hp)}, posture ${Math.round(foe.posture)} of ${foe.maxPosture}` : 'none'], ['Its mind', foe ? `${foe.brain!.mode}${foe.brain!.hasToken ? ', may attack' : ''}, ${foe.state.name}${foe.state.attack ? ` / ${foe.state.attack.id}` : ''}` : ''], ['Fighting', `${sim.actors.filter((x) => engaged(x) && alive(x)).length} in the fight, ${sim.actors.filter((x) => x.brain?.hasToken).length} may attack`], ['Time', `all ${n(sim.timeScale)}, enemies ${n(sim.clock.world)}${sim.frozen ? ', held' : ''}`],
      ['Picture', `${ui().fps} fps, ${n(this.frameMs, 1)} ms, ${i.calls} draws, ${Math.round(i.triangles / 1000)}k triangles`],
    ].map(([k, x]) => `${k.padEnd(10)}${x}`).join('\n');
  }

  private onEvent(e: SimEvent) {
    const { audio, rig, sim } = this, me = sim.hero.id, K = ui().shake, at = (id: number) => sim.actor(id)?.pos ?? sim.hero.pos;
    switch (e.type) {
      case 'swing': this.hear(at(e.actor), e.actor === me, () => (e.actor === me && /^(punch|kick)/.test(e.attack) ? audio.throwFist(e.attack.startsWith('kick')) : audio.swing(e.heavy, e.actor === me))); break;
      case 'hit': {
        const id = hitImpact(e, e.target === me); rig.impact(id, e.dirX, e.dirZ, K);
        if (e.target === me) { this.hear(at(e.attacker), true, () => audio.hurt()); setUi({ hurt: 1 }); this.hurtFrom = { ...at(e.attacker) }; this.hurtT = 1; } else this.hear(e.at, true, () => { const soft = id === 'fist' || id === 'fistHard', shot = id === 'arrow' || id === 'arrowHead', p = id === 'light' || id === 'fist' || id === 'arrow' ? 0 : id === 'heavy' || soft || shot ? 1 : 2; if (soft) audio.fist(p > 0, e.attack.startsWith('kick')); else if (shot) audio.arrowIn(true); else audio.hit(p); const foe = sim.actor(e.target); if (foe?.kind === 'soldier') audio.armour(p); if (foe?.state.name === 'hit' && p) audio.stagger(); });
        break;
      }
      case 'blocked': this.hear(at(e.attacker), true, () => (e.shield ? audio.shield() : audio.block())); { const f = at(e.attacker), h = at(e.target), n = dist2D(f, h) || 1; rig.impact(e.shield ? 'shield' : 'block', (h.x - f.x) / n, (h.z - f.z) / n, K); } break;
      case 'parried': this.hear(at(e.attacker), true, () => audio.parry()); this.hear(at(e.attacker), false, () => audio.stagger()); { const f = at(e.attacker), h = sim.hero.pos, n = dist2D(f, h) || 1; rig.impact('parry', (f.x - h.x) / n, (f.z - h.z) / n, K); } break;
      case 'guardBreak': audio.break(); rig.impact('guardBreak', 0, 0, K); break;
      case 'postureBreak': this.hear(e.at, true, () => audio.break()); rig.impact('postureBreak', 0, 0, K); break;
      case 'perfectDodge': audio.perfect(e.slowed); break;
      case 'dodge': case 'traverse': case 'jump': audio.dodge(); break;
      case 'land': audio.land(e.hard); rig.impact('land', 0, 0, e.hard ? K * 2 : K); break;
      case 'ability': if (e.phase !== 'end') audio.awaken(e.phase === 'peak'); if (e.phase === 'peak') rig.impact('execute', 0, 0, K * 0.7); break;
      case 'shock': this.hear(e.at, true, () => audio.shock()); rig.impact('shock', 0, 0, K / (1 + dist2D(e.at, sim.hero.pos) * 0.06)); break;
      case 'executeImpact': audio.execute(e.final); rig.impact(e.final ? 'finalBlow' : 'execute', 0, 0, K); break;
      case 'loose': audio.loose(); break; case 'draw': audio.drawBow(); break; case 'dry': this.toast('No arrows left'); audio.ui(); break;
      case 'arrowStuck': this.hear(e.at, true, () => audio.arrowIn(false)); break; case 'arrowTaken': audio.taken(false); break;
      case 'crouch': audio.cloth(); break; case 'takedown': audio.grab(); break;
      case 'glow': audio.glow(); break; case 'surge': audio.surge(); rig.shake(0.5 * K); break; case 'ward': audio.wardBurns(); rig.shake(0.6 * K); break;
      case 'takedownImpact': audio.takedown(e.blade); rig.impact('takedown', 0, 0, K); break;
      case 'armed': audio.taken(true); if (!this.training && !ui().place) this.toast(ARSENAL[e.arm].name); break;
      case 'death': this.hear(e.at, false, () => audio.death()); break;
      case 'alerted': audio.growl(sim.actor(e.actor)?.kind === 'guardian'); break;
      case 'suspicious': this.hear(at(e.actor), false, () => audio.wonder()); break;
      case 'phase': audio.growl(true); audio.shock(); rig.shake(K); break;
      case 'heal': audio.heal(); break;
      case 'fell': audio.fall(); setUi({ hurt: 1 }); rig.snap(sim); break;
      case 'gate': audio.gate(e.phase === 'done'); if (e.phase === 'done') rig.shake(0.7 * K); break;
      case 'checkpoint': if (this.training) break; if (e.rest) { audio.shrine(); this.toast('The ancestors keep your place'); } else this.toast('Checkpoint'); break;
      case 'lore': audio.lore(); this.input.release(); this.input.enabled = false; if (this.bot) break; setUi({ lore: LORE[e.id] }); break;
      case 'say': this.say(e.lines); break;
      case 'objective': setUi({ objective: e.text }); break;
      case 'place': { const p = { title: e.title, subtitle: e.subtitle }; setUi({ place: p }); this.after(4.6, () => { if (ui().place === p) setUi({ place: null }); }); break; }
      case 'hint': this.hint(e.text); break;
      case 'cutscene': if (!e.on && e.skipped && e.id !== 'guardian-intro') { this.queue = []; this.lineT = 0; this.audio.hush(); setUi({ place: null }); } if (e.id === 'opening') setUi({ standIn: e.on && TEMPORARY_VOICE });  { const card = NAME_CARDS[e.id]; if (card && e.on) this.after(card.at, () => { if (this.sim.cutscene) setUi({ nameCard: card }); }); if (card && !e.on) this.after(0.8, () => setUi({ nameCard: null })); } break;
      case 'playerDeath': audio.died(); this.after(1.1, () => { if (sim.hero.state.name === 'dead') { setUi({ screen: 'dead', subtitle: null }); this.input.release(); this.input.enabled = false; } }); this.queue = []; break;
      case 'victory': audio.victory(); this.input.release(); this.input.enabled = false; setUi({ screen: 'ended' }); break;
    }
  }
  private toast(text: string) { setUi({ toast: text }); this.after(3.3, () => { if (ui().toast === text) setUi({ toast: null }); }); }
  dispose() { this.input?.dispose(); this.sim?.dispose(); }
}
export const game = new Game();
