import { HalfFloatType, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { GameAudio } from './audio/audio';
import { skyEnvironment } from './render/world/backdrop';
import { still } from './render/effects/cleanFrame';
import { LITE } from './config/quality';
import { PHONE } from './state/device';
import { HINTS, LINES, LORE, NAME_CARDS, STORY_TEXTS, type Line } from './config/story';
import { ENEMIES } from './config/enemies';
import { ABILITIES } from './config/abilities';
import { PLAYER } from './config/tuning';
import { Input } from './input/input';
import { FALLEN_HOMELAND } from './level/fallenHomeland';
import { CameraRig } from './render/cameraRig';
import { loadAllClips } from './render/character/glb/clipLibrary';
import { loadEnvironment } from './render/world/assets';
import { loadSurfaces } from './render/world/materials';
import { loadHero } from './render/character/native/heroModel';
import { foeModel, loadAshbound, loadHeavies } from './render/character/native/ashboundModel';
import { loadModels } from './render/character/glb/model';
import { Stage } from './render/stage';
import { Bot } from './sim/bot';
import { DRILLS, Training, trainingLevel } from './sim/training';
import { DebugLines } from './render/debugLines';
import { WEAPONS, type SocketSpec } from './config/weapons';
import { HeroView } from './render/character/native/HeroView';
import { hitImpact } from './config/impact';
import { alive } from './sim/combat';
import { engaged, inCover, risen } from './sim/enemy';
import { ARMS, ARSENAL } from './config/arsenal';
import { dist2D } from './sim/math';
import { aimTarget, lockTarget } from './sim/targeting';
import { Simulation } from './sim/simulation';
import { REST, RESTS, TEMPORARY_VOICE } from './config/voice';
import { BUSES, MUSIC_RULES, type MusicState } from './config/music';
import { MUSIC } from './config/musicBank';
import { Director, type Facts } from './audio/director';
import type { Save } from './sim/progress';
import type { Actor, SimEvent } from './sim/types';
import { keep, kept, setUi, useUi, type UiState } from './state/store';

const v = new Vector3(), NONE: readonly number[] = [], MARKS: Record<string, readonly number[]> = Object.fromEntries(Object.entries(ENEMIES).map(([k, d]) => [k, (d.stages ?? []).map((s) => s.at)]));
const ui = () => useUi.getState();

/** What plays under each page of story, and under each scene. Scenes that are not here take the music of the field. */
const STORY_MUSIC: Record<string, MusicState> = { opening: 'opening', hunter: 'emotional', silent: 'danger', commander: 'danger', sanctuary: 'ancestors', whispering: 'emotional' };
const SCENE_MUSIC: Record<string, MusicState> = { oathkeeper: 'heroic', blessing: 'ancestors', 'general-falls': 'emotional', 'commander-intro': 'danger', 'general-intro': 'danger', gate: 'heroic' };

/** Conducts a frame: device input -> simulation -> events -> picture, sound and interface. */
export class Game {
  readonly audio = new GameAudio();
  sim!: Simulation; stage!: Stage; input!: Input; rig!: CameraRig;
  overlay: HTMLDivElement | null = null;
  /** The read-out writes here directly, so it costs the interface nothing. */
  readout: HTMLPreElement | null = null;
  training: Training | null = null; private home: Simulation | null = null; private lines = new DebugLines(); private gl!: WebGLRenderer; private readT = 0; private frameMs = 0; private storyObjective = '';
  bot: Bot | null = null;
  private queue: Line[] = []; private lineT = 0; private lineId = 0;
  private timers: { t: number; f: () => void }[] = [];
  private bars: HTMLDivElement[] = []; private dot: HTMLDivElement | null = null;
  private slowT = 0; private advised = false; private fpsT = 0; private fpsN = 0; private ready = false; private wantRespawn = false;
  private onFoe = false; private hurtFrom: { x: number; z: number } | null = null; private hurtT = 0; private marks!: { reticle: HTMLDivElement; hurt: HTMLDivElement; eyes: HTMLDivElement[]; compass: HTMLDivElement; goal: HTMLDivElement };
  private hintsSeen = new Set<string>();

  async load(scene: Scene, gl: WebGLRenderer, cam: PerspectiveCamera) {
    void this.audio.preload(); this.tune(ui()); useUi.subscribe((a, b) => { if (a.levels !== b.levels || a.muted !== b.muted || a.references !== b.references) this.tune(a); });
    this.audio.listen(() => undefined); void this.audio.findReferences().then((n) => setUi({ refCount: n }));
    const pause = () => new Promise<void>((r) => setTimeout(r, 16));
    setUi({ loadingText: 'Reading the land', progress: 0.05 }); await pause();
    this.sim = await Simulation.create(FALLEN_HOMELAND, (Math.random() * 1e9) | 0);
    this.stage = new Stage(this.sim);
    const official = Promise.all([loadHero(gl), loadAshbound(gl), loadHeavies(gl)]);
    await Promise.all([loadSurfaces(), loadEnvironment(gl), official.then(([h, s]) => loadModels(gl, (u) => setUi({ loadingText: 'Calling the exile', progress: 0.05 + 0.1 * u }), [...(h ? [] : ['ade' as const]), ...(s ? [] : ['soldier' as const]), ...(foeModel('brute') ? [] : ['brute' as const]), 'guardian'])), loadAllClips()]);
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
    this.stage.onStep = (a, sp) => { if (dist2D(a.pos, this.sim.hero.pos) < 16 && ui().screen === 'playing') this.hear(a.pos, a === this.sim.hero, () => { this.audio.step(a.kind === 'brute' || a.kind === 'general', sp > 3, this.stage.groundAt(a.pos), a === this.sim.hero); if (a === this.sim.hero && (sp > 3 || Math.random() < 0.35)) this.audio.gear(sp > 3); if (a.brain && a.kind !== 'straggler' && a.kind !== 'brute' && sp > 2.2) this.audio.mail(); }); if ((a.kind === 'brute' || a.kind === 'general') && dist2D(a.pos, this.sim.hero.pos) < 9) this.rig.shake(0.12 * ui().shake); };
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
    const old = kept<Save>(), at = (old?.v === 2 || old?.v === 3) && FALLEN_HOMELAND.checkpoints.find((c) => c.id === old.checkpoint);
    setUi({ progress: 1, screen: 'title', saved: at ? at.name ?? 'The Fallen Homeland' : null });
  }

  // ---- Screens ----
  /** From the opening words, or from the last checkpoint of a saved journey. */
  begin(resume = false) {
    this.audio.start(); this.audio.uiStart(); this.begun = true; this.freshMusic();
    const save = resume ? kept<Save>() : null; if (!save) { keep(null); setUi({ dark: 1 }); this.tell('opening'); return; }
    this.sim.progress.restore(save); this.stage.show(this.sim); setUi({ screen: 'playing', dark: 1 }); this.rig.scene.dark = 1; this.take();
  }
  /** The faders as the player has them. */
  private tune(s: UiState) { for (const b of BUSES) this.audio.setLevel(b, s.levels[b]); this.audio.setMuted(s.muted); this.audio.setReferences(s.references); }
  /** Another life, journey or level: music begins from its first bar, and nothing decoded for the old one is kept. */
  private freshMusic() { this.director.reset(); this.audio.freshMusic(); }
  private director = new Director();
  /** Files the player picks are only ever read by this page. */
  useFiles(files: FileList | null) { if (!files?.length) return; this.audio.start(); const n = this.audio.takeFiles(files); setUi({ refCount: this.audio.references, ownVoice: ui().ownVoice + n.voice, ...(n.music ? { references: true } : {}) }); if (n.music) this.audio.setReferences(true); }
  // ---- Pages of story: the game stands still behind them ----
  private page: { t: number; next: number; /** Waits this long at most for the voice to be ready. */ hold: number } | null = null; private told: string | null = null; private again = false;
  private keys(id: string) { return STORY_TEXTS[id].lines.map((_, i) => `${id}${i + 1}`); }
  private tell(id: string) {
    if (this.bot) { this.told = id; this.turn(); return; } this.told = id; this.quiet(); this.audio.setPaused(false); this.audio.setIntensity(0, false); this.input.release(); this.input.enabled = false;
    const p = (this.page = { t: 0, next: 1.6, hold: 0 }); if (ui().narration && this.audio.has(`${id}1`)) { p.hold = 4; void this.audio.learn(this.keys(id)).then(() => { p.hold = 0; }); }
    setUi({ screen: 'story', story: { id, shown: 0, title: false } });
  }
  /** Hears the opening again from the title, and comes back to it. */
  replay() { this.audio.start(); this.audio.ui(); this.again = true; this.tell('opening'); }
  /** The page from its first line. */
  restartStory() { const st = ui().story; if (!st) return; this.audio.hush(); this.page = { t: 0, next: 0.9, hold: 0 }; setUi({ story: { ...st, shown: 0, title: false } }); }
  /** Whether this page is being read aloud by a stand-in voice. */
  narrated(id: string) { return TEMPORARY_VOICE && ui().narration && this.audio.has(`${id}1`); }
  private read1(dt: number) {
    const p = this.page, st = ui().story; if (!p || !st) return; if ((p.t += dt) < p.next || p.t < p.hold) return; const S = STORY_TEXTS[st.id], n = st.shown;
    // The line appears as its first word is spoken, and the next waits for the last word and a breath. Without a voice, it waits as long as reading takes.
    if (n < S.lines.length) { const said = ui().narration ? this.audio.say(`${st.id}${n + 1}`, true) : 0; p.next = p.t + (said ? said + (RESTS[st.id]?.[n] ?? REST) : 1.5 + S.lines[n].split(' ').length * 0.27); setUi({ story: { ...st, shown: n + 1 } }); return; }
    if (S.title && !st.title) { this.card(); return; } p.next = Infinity; if (st.title) this.turn();
  }
  private card() { const st = ui().story!; this.audio.hush(); this.audio.glow(); setUi({ story: { ...st, title: true } }); this.page!.next = this.page!.t + 4.6; }
  /** Continue: the next line at once, then the title, then the game. */
  nextLine() { const st = ui().story, p = this.page; if (!st || !p || p.t < 0.35) return; const S = STORY_TEXTS[st.id]; this.audio.hush(); if (st.title) return this.turn(); if (st.shown >= S.lines.length) { if (S.title) this.card(); else this.turn(); return; } p.next = p.t; p.hold = 0; }
  skipStory() { const st = ui().story; if (!st || !this.page) return; this.audio.hush(); if (STORY_TEXTS[st.id].title && !st.title) this.card(); else this.turn(); }
  /** The page is closed and Ade is given back. The last one of the chapter leads to its end instead. */
  private turn() {
    const id = this.told!; this.told = null; this.page = null; this.audio.forgetLines(this.keys(id)); if (this.again) { this.again = false; setUi({ story: null, screen: 'title' }); return; } if (id === 'whispering') { this.finish(); return; }
    setUi({ story: null, screen: 'playing', dark: 1 }); this.rig.scene.dark = 1; if (!this.bot) this.take(); else this.rig.snap(this.sim); if (id !== 'opening') this.store();
  }
  private finish() { keep(null); this.audio.victory(); this.director.reset(); this.input.release(); this.input.enabled = false; setUi({ story: null, screen: 'ended' }); }
  private store() { if (!this.training && !this.bot) keep(this.sim.progress.save()); }
  // ---- Training ground: the same rules and the same place, with drills instead of a story ----
  async train(trial = false) {
    if (this.training) { if (trial) this.trial(); return; } this.audio.start(); this.audio.uiStart(); this.freshMusic();
    const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND), 7); this.home = this.sim; this.storyObjective = ui().objective; this.quiet();
    this.sim = sim; this.training = new Training(sim); this.stage.show(sim); this.applyDrills();
    setUi({ screen: 'playing', training: true, objective: '', debug: false, bench: false }); this.take();
    if (!trial) setUi({ hint: HINTS.training }); this.after(12, () => { if (ui().hint === HINTS.training) setUi({ hint: null }); }); if (trial) this.trial();
  }
  leaveTraining() {
    if (!this.training || !this.home) return; const old = this.sim, title = !this.begun; this.quiet(); this.sim = this.home; this.home = null; this.training = null; this.stage.show(this.sim); old.dispose(); this.freshMusic();
    setUi({ training: false, bench: false, lines: false, debug: false, objective: this.storyObjective }); this.input.free = false; this.lines.lines.visible = false;
    if (title) { this.input.release(); this.input.enabled = false; this.audio.setPaused(false); setUi({ screen: 'title' }); } else { this.take(); this.pause(); }
  }
  private begun = false;
  /** Nothing said, slowed or half finished may cross from one run into the other. */
  private quiet() { this.sim.clock.settle(); this.audio.setBend(0); this.timers = []; this.queue = []; this.lineT = 0; setUi({ subtitle: null, done: null, place: null, hint: null, nameCard: null, toast: null, boss: null, prompt: null, letterbox: false, hurt: 0 }); }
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

  pause() { if (ui().screen !== 'playing' || ui().lore) return; this.input.release(); this.input.enabled = false; this.audio.setPaused(true); this.sim.clock.settle(); this.audio.setBend(0); setUi({ screen: 'paused' }); }
  resume() { this.input.enabled = true; this.input.capture(); this.audio.setPaused(false); setUi({ screen: 'playing' }); }
  closeLore() { if (!ui().lore) return; this.audio.ui(); setUi({ lore: null }); this.input.enabled = true; this.input.capture(); }
  respawn() { if (!this.sim.canRespawn) { this.wantRespawn = this.sim.hero.state.name === 'dead'; return; } this.wantRespawn = false; this.sim.respawn(); this.rig.snap(this.sim); this.input.yaw = this.sim.hero.yaw; this.input.pitch = 0.12; this.input.enabled = true; this.input.capture(); this.freshMusic(); setUi({ screen: 'playing', boss: null, hurt: 0 }); }

  private after(t: number, f: () => void) { this.timers.push({ t, f }); }
  /** Plays a cue from where it happened, relative to the way the camera looks. */
  private hear(at: { x: number; z: number }, mine: boolean, play: () => void) { const h = this.sim.hero.pos, dx = at.x - h.x, dz = at.z - h.z, d = Math.hypot(dx, dz), y = this.input.yaw; this.audio.from(d < 0.3 ? 0 : ((-Math.cos(y) * dx + Math.sin(y) * dz) / d) * Math.min(1, d / 2.5), d, mine, play, d < 0.3 ? 0 : Math.max(0, -(Math.sin(y) * dx + Math.cos(y) * dz) / d)); }
  private say(key: string) { if (this.training) return; this.queue.push(...LINES[key].map((l, i) => ({ ...l, voice: `${key}${i + 1}` }))); }
  /** One thing at a time: advice waits until the name of a place has gone. */
  private hint(key: string) { if (this.hintsSeen.has(key)) return; if (ui().place) { this.after(1, () => this.hint(key)); return; } this.hintsSeen.add(key); setUi({ hint: HINTS[key] }); const h = HINTS[key]; this.after(9, () => { if (ui().hint === h) setUi({ hint: null }); }); }

  /** What is true right now, for the director of music. */
  private facts(): Facts {
    const { sim } = this, s = ui(), cs = sim.cutscene?.def.id, boss = sim.actors.find((a) => a.brain && (a.brain.def.phases || a.brain.def.stages) && engaged(a) && alive(a)), b = boss?.brain, h = sim.hero.pos;
    return {
      told: s.screen === 'title' ? 'menu' : s.screen === 'ended' ? 'victory' : s.story ? STORY_MUSIC[s.story.id] ?? 'emotional' : cs ? SCENE_MUSIC[cs] ?? null : this.training && !sim.inCombat ? 'silent' : null,
      dead: sim.hero.state.name === 'dead', fight: sim.inCombat, boss: !!boss && !this.training, rage: !!b && risen(b), turning: !!b?.def.stages && boss!.state.name === 'phaseShift' && !!b.def.stages[b.phase - 1]?.burst,
      threat: sim.actors.some((a) => a.brain && alive(a) && a.state.name !== 'dormant' && !engaged(a) && dist2D(a.pos, h) < MUSIC_RULES.threat && Math.abs(a.pos.y - h.y) < 8), holy: this.stage.holyAt(h),
    };
  }
  private music(dt: number) {
    const { sim, audio } = this, s = ui(), f = this.facts(), want = this.director.update(s.screen === 'paused' ? 0 : dt, f); audio.setMusic(want);
    // A great fight opens up as it goes on; everything else is heard whole.
    audio.drive(want === 'boss' && s.boss ? 0.35 + 0.65 * (1 - s.boss.hp) : want === 'combat' ? 0.8 : 1); audio.setRain(s.story ? 0.35 : this.stage.weather.rain);
    audio.setDialogue(!!s.subtitle && (!!sim.cutscene || !!s.boss)); const z = sim.hero.pos.z;
    audio.update(dt, { open: s.screen === 'playing' && !f.fight && !f.told, holy: f.holy, ruins: (z < -20 && z > -74) || z < -236 });
    audio.setFire(this.ready && s.screen !== 'title' && !s.story ? this.stage.fireAt(sim.hero.pos) : 0);
  }

  // ---- Phones: lowers the sharpness a step at a time until the picture runs evenly ----
  private even = { wait: 4, sum: 0, n: 0, before: 0, done: false };
  private settle(fps: number) {
    const e = this.even, s = ui(); if (e.done || s.screen !== 'playing' || s.letterbox) { e.wait = Math.max(e.wait, 2); return; } if (e.wait-- > 0) return;
    e.sum += fps; if (++e.n < 4) return; const now = e.sum / e.n; e.sum = e.n = 0;
    // A step that bought nothing is taken back: the phone is held at that rate by something else, such as its battery saver.
    if (e.before && now < e.before * 1.06) { setUi({ sharp: s.sharp - 1 }); e.done = true; return; }
    if (now >= LITE.steady) { e.before = 0; return; } if (s.sharp >= LITE.sharp.length - 1) { e.done = true; return; }
    e.before = now; e.wait = 3; setUi({ sharp: s.sharp + 1 });
  }

  // ---- Frame ----
  update(dt: number, cam: PerspectiveCamera, viewportH: number) {
    if (!this.ready) return;
    const real = Math.min(dt, 0.6); dt = Math.min(dt, 0.1);
    const { sim, rig, stage } = this, s = ui();
    this.fpsT += dt; this.fpsN++; if (this.fpsT > 0.5) {
      const fps = this.fpsN / this.fpsT; setUi({ fps: Math.round(fps) }); if (PHONE) this.settle(fps);
      // Never lowers sharpness by itself. It only tells the player where the setting is.
      this.slowT = fps < 42 && s.screen === 'playing' && !this.sim.cutscene ? this.slowT + this.fpsT : 0;
      if (this.slowT > 5 && !this.advised && s.quality !== 'low' && (!PHONE || this.even.done)) { this.advised = true; this.toast('Running slowly? Pause and set Graphics to Performance'); }
      this.fpsT = 0; this.fpsN = 0; }
    this.music(dt);

    still.on = s.screen === 'story'; if (!still.on) still.drawn = 0;
    if (s.screen === 'story') { this.read1(real); if (still.drawn < 4) stage.update(dt, 1, cam, viewportH, 0); return; }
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
    // A page of story waits for whatever is being said or shown to finish.
    if (this.waiting && !sim.cutscene && !this.queue.length && this.lineT < 0.2 && (this.waitT -= dt) < 0 && sim.hero.state.name !== 'dead') { const id = this.waiting; this.waiting = null; this.tell(id); }
  }

  private waiting: string | null = null; private waitT = 0; private bossPhase = -1; private doneId = 0;
  private words(dt: number) {
    for (const t of [...this.timers]) if ((t.t -= dt) <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t.f(); }
    this.lineT -= dt;
    if (this.lineT > 0) return;
    const l = this.queue.shift();
    if (l) { this.lineT = l.time; setUi({ subtitle: { who: l.who, text: l.text, id: ++this.lineId } }); if (l.voice && ui().narration) void this.audio.speak(l.voice, l.who !== 'ADE'); } else if (ui().subtitle) setUi({ subtitle: null });
  }

  private hud(dt: number, cam: PerspectiveCamera) {
    const { sim } = this, h = sim.hero, p = sim.player, boss = sim.actors.find((a) => a.brain && (a.brain.def.phases || a.brain.def.stages) && engaged(a) && alive(a)), n = sim.progress.quest.count;
    this.bossPhase = boss && !this.training ? (boss.kind === 'general' ? boss.brain!.phase : 0) : -1;
    const pr = sim.progress.prompt();
    const cur = ui();
    const prompt = pr ? (cur.prompt?.text === pr.text && cur.prompt.blocked === !!pr.blocked ? cur.prompt : { text: pr.text, blocked: !!pr.blocked }) : null;
    setUi({
      hp: h.hp / h.maxHp, stamina: Math.round((p.stamina / p.maxStamina) * 200) / 200, blessed: p.blessed, power: sim.abilities.unlocked.has('ancestralWrath') && p.owned.has('oathkeeper') ? Math.ceil(sim.abilities.waiting('ancestralWrath') * 10) / 10 : -1, heals: p.heals, focus: p.focus > 0, exhausted: p.exhausted, prompt, weapon: p.weapon, owned: ARMS.filter((x) => p.owned.has(x)).join(), arrows: p.arrows, stance: p.crouching ? (inCover(sim) ? 'hidden' : 'low') : '', fighting: sim.inCombat, letterbox: !!sim.cutscene || h.state.name === 'execute', hurt: Math.max(0, cur.hurt - dt * 1.6),
      boss: boss && !sim.cutscene ? { name: boss.name, hp: boss.hp / boss.maxHp, posture: boss.posture / boss.maxPosture, phase: boss.brain!.phase, marks: (MARKS[boss.kind] ?? NONE).slice(boss.brain!.phase) } : null, count: n && !this.training ? `${n.n} of ${n.of}` : '',
    });
    this.audio.setIntensity(sim.inCombat && h.state.name !== 'dead' ? (boss ? 0.85 + 0.15 * Math.max(0, this.bossPhase) : 0.7) : 0, !!boss);
    this.markers(cam, dt);
  }

  /** Floating enemy bars and the lock-on mark are moved directly; React never sees them. */
  private markers(cam: PerspectiveCamera, dt: number) {
    const o = this.overlay; if (!o) return;
    if (!this.dot) {
      this.dot = document.createElement('div'); this.dot.className = 'lock'; o.append(this.dot);
      for (let i = 0; i < 6; i++) { const b = document.createElement('div'); b.className = 'bar'; b.innerHTML = '<i></i><u></u>'; o.append(b); this.bars.push(b); }
      const el = (c: string, html = '') => { const d = document.createElement('div'); d.className = c; d.innerHTML = html; o.append(d); return d; };
      this.marks = { compass: el('compass', ['N', '', 'E', '', 'S', '', 'W', ''].map((c) => `<span>${c || '·'}</span>`).join('') + '<i></i>'), goal: el('goalmark', '<i></i><span></span>'), reticle: el('reticle', '<i></i><i></i><i></i><b></b>'), hurt: el('hurtdir'), eyes: Array.from({ length: 5 }, () => el('eye', '<svg viewBox="-12 -8 24 16"><path class="o" d="M-10 0Q0-9 10 0Q0 9-10 0Z"/><path class="f" pathLength="1" d="M-10 0Q0-9 10 0Q0 9-10 0Z"/><circle r="2.6"/></svg>')) };
    }
    const w = o.clientWidth, h = o.clientHeight, { sim } = this;
    const place = (el: HTMLElement, x: number, y: number, z: number) => { v.set(x, y, z).project(cam); if (v.z > 1) return false; el.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px)`; return true; };
    const hard = lockTarget(sim), t = sim.cutscene ? null : aimTarget(sim); this.dot.classList.toggle('soft', !hard);
    this.dot.style.opacity = t && sim.hero.state.name !== 'execute' && place(this.dot, t.pos.x, t.pos.y + t.height * 0.62, t.pos.z) ? '1' : '0';
    this.sight(cam, w, h, dt); this.guide(w, h, cam, dt);
    const foes = sim.actors.filter((a) => a.brain && !a.brain.def.phases && !a.brain.def.stages && alive(a) && engaged(a) && dist2D(a.pos, sim.hero.pos) < 18).slice(0, 6) as Actor[];
    this.bars.forEach((b, i) => {
      const e = foes[i]; if (!e || sim.cutscene || !place(b, e.pos.x, e.pos.y + e.height + 0.32, e.pos.z)) { b.style.opacity = '0'; return; }
      b.style.opacity = e.state.name === 'executed' ? '0' : '1'; b.classList.toggle('broken', e.state.name === 'broken');
      (b.children[0] as HTMLElement).style.setProperty('--v', String(Math.max(0, e.hp / e.maxHp))); (b.children[1] as HTMLElement).style.setProperty('--v', String(e.posture / e.maxPosture));
    });
  }

  private goalT = 0;
  /** The compass, and the mark over where the objective is. Both step back in a fight, where the foe is the objective. */
  private guide(w: number, h: number, cam: PerspectiveCamera, dt: number) {
    const { sim } = this, { compass, goal } = this.marks, m = this.training || sim.cutscene ? null : sim.progress.quest.mark(), yaw = this.input.yaw; this.goalT += dt;
    compass.style.opacity = sim.cutscene || this.training || ui().boss ? '0' : sim.inCombat ? '0.45' : '1'; const W = 190, off = (a: number) => { const d = Math.atan2(Math.sin(a), Math.cos(a)); return -d / 1.15; };
    [...compass.children].forEach((c, i) => { const el = c as HTMLElement; if (i === 8) { if (!m) { el.style.opacity = '0'; return; } const k = off(Math.atan2(m.x - sim.hero.pos.x, m.z - sim.hero.pos.z) - yaw), q = Math.max(-1, Math.min(1, k)); el.style.opacity = '1'; el.style.transform = `translateX(${(q * W).toFixed(1)}px)`; el.classList.toggle('side', q !== k); return; }
      const k = off(Math.PI - (i * Math.PI) / 4 - yaw); el.style.opacity = Math.abs(k) > 1 ? '0' : String(1 - Math.abs(k) ** 3); el.style.transform = `translateX(${(k * W).toFixed(1)}px)`; });
    const d = m ? dist2D(m, sim.hero.pos) : 0; if (!m || !ui().markers || d < 3.2 || (sim.inCombat && d < 16)) { goal.style.opacity = '0'; return; }
    v.set(m.x, m.y, m.z).project(cam); let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h; if (v.z > 1 || x < 50 || x > w - 50 || y < 90 || y > h - 120) { if (v.z > 1 || x < 50 || x > w - 50) { goal.style.opacity = '0'; return; } y = Math.max(90, Math.min(h - 120, y)); }
    goal.style.opacity = this.goalT < 7 || d < 22 ? '1' : '0.5'; goal.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const t = `${Math.round(d)} m`; if (goal.lastElementChild!.textContent !== t) goal.lastElementChild!.textContent = t;
  }

  /** The reticle, where the last blow came from, and who is starting to notice. */
  private sight(cam: PerspectiveCamera, w: number, h: number, dt: number) {
    const { sim } = this, { reticle, hurt, eyes } = this.marks, s = sim.hero.state, on = s.name === 'aim' && !sim.cutscene;
    reticle.style.opacity = on ? '1' : sim.player.weapon === 'bow' && !sim.cutscene && sim.hero.state.name !== 'dead' ? '0.5' : '0'; if (!on) { reticle.style.setProperty('--gap', '20px'); reticle.classList.remove('full'); reticle.classList.toggle('foe', this.onFoe); } if (on) { const c = s.fired ? 0 : s.charge ?? 0; reticle.style.setProperty('--gap', `${(20 - 14 * c).toFixed(1)}px`); reticle.classList.toggle('full', c >= 1); reticle.classList.toggle('foe', this.onFoe); }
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
      ['Stamina', `${Math.round(p.stamina)} of ${p.maxStamina}${p.exhausted ? ', spent' : ''}`], ['Health', `${Math.round(h.hp)} of ${h.maxHp}`], ['Openings', open], ['Speed', `${n(Math.hypot(h.vx, h.vz), 1)} m/s${h.grounded ? '' : ', airborne'}`],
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
        if (e.target === me) { this.hear(at(e.attacker), true, () => audio.hurt()); setUi({ hurt: 1 }); this.hurtFrom = { ...at(e.attacker) }; this.hurtT = 1; } else this.hear(e.at, true, () => { const soft = id === 'fist' || id === 'fistHard', shot = id === 'arrow' || id === 'arrowHead', p = id === 'light' || id === 'fist' || id === 'arrow' ? 0 : id === 'heavy' || soft || shot ? 1 : 2; if (soft) audio.fist(p > 0, e.attack.startsWith('kick')); else if (shot) audio.arrowIn(true); else audio.hit(p); if (sim.player.awakened && !shot && !soft && p) audio.blessedHit(id === 'wrath'); const foe = sim.actor(e.target); if (foe?.brain && foe.kind !== 'straggler') audio.armour(p); if (foe?.state.name === 'hit' && p) audio.stagger(); });
        break;
      }
      case 'blocked': this.hear(at(e.attacker), true, () => (e.shield ? audio.shield() : audio.block())); { const f = at(e.attacker), h = at(e.target), n = dist2D(f, h) || 1; rig.impact(e.shield ? 'shield' : 'block', (h.x - f.x) / n, (h.z - f.z) / n, K); } break;
      case 'parried': this.hear(at(e.attacker), true, () => audio.parry()); this.hear(at(e.attacker), false, () => audio.stagger()); { const f = at(e.attacker), h = sim.hero.pos, n = dist2D(f, h) || 1; rig.impact('parry', (f.x - h.x) / n, (f.z - h.z) / n, K); } break;
      case 'guardBreak': audio.break(); rig.impact('guardBreak', 0, 0, K); break;
      case 'postureBreak': this.hear(e.at, true, () => audio.break()); rig.impact('postureBreak', 0, 0, K); break;
      case 'perfectDodge': audio.perfect(e.slowed); break;
      case 'dodge': audio.dodge(!sim.hero.state.variant); break; case 'traverse': case 'jump': audio.dodge(); break;
      case 'land': audio.land(e.hard); rig.impact('land', 0, 0, e.hard ? K * 2 : K); break;
      case 'notReady': this.toast(`${ABILITIES[e.id].name} returns in ${Math.ceil(e.left)} s`); break;
      case 'ability': if (e.id === 'ancestralWrath') { audio.wrath(e.phase === 'peak'); if (e.phase === 'peak') this.director.unleash(); if (e.phase === 'peak') rig.impact('shock', Math.sin(sim.hero.yaw), Math.cos(sim.hero.yaw), K * 0.55); break; } if (e.phase !== 'end') audio.awaken(e.phase === 'peak'); if (e.phase === 'peak') rig.impact('execute', 0, 0, K * 0.7); break;
      case 'shock': this.hear(e.at, true, () => audio.shock()); rig.impact('shock', 0, 0, K / (1 + dist2D(e.at, sim.hero.pos) * 0.06)); break;
      case 'executeImpact': audio.execute(e.final); rig.impact(e.final ? 'finalBlow' : 'execute', 0, 0, K); break;
      case 'loose': audio.loose(); break; case 'draw': audio.drawBow(); break; case 'dry': this.toast(this.sim.progress.quest.current?.refill ? 'No arrows left. The marker shows where there are more' : 'No arrows left'); audio.ui(); break;
      case 'arrowStuck': this.hear(e.at, true, () => audio.arrowIn(false)); break; case 'arrowTaken': audio.taken(false); break;
      case 'crouch': audio.cloth(); break; case 'takedown': audio.grab(); break;
      case 'glow': audio.glow(); break; case 'surge': audio.surge(); rig.shake(0.5 * K); break; case 'barrier': { const b = sim.level.barriers.find((x) => x.id === e.id)!; if (b.look === 'bridge') { this.after(0.95, () => { audio.shock(); rig.shake(0.5 * K); }); audio.gate(false); } else this.hear(b, false, () => audio.wardBurns()); break; }
      case 'targetHit': this.hear(e.at, true, () => audio.arrowIn(false)); this.hear(e.at, false, () => audio.stagger()); break;
      case 'stone': audio.throwFist(false); break; case 'stoneLand': this.hear(e.at, false, () => audio.arrowIn(false)); break;
      case 'supply': if (e.heals + e.arrows === 0) { this.toast('You can carry no more'); break; } audio.taken(false); this.toast([e.heals && `${e.heals} healing draught${e.heals > 1 ? 's' : ''}`, e.arrows && `${e.arrows} arrows`].filter(Boolean).join(', ')); break;
      case 'takedownImpact': audio.takedown(e.blade); rig.impact('takedown', 0, 0, K); break;
      case 'armed': audio.taken(true); if (!this.training && !ui().place) this.toast(ARSENAL[e.arm].name); break;
      case 'death': { this.hear(e.at, false, () => audio.death()); const d = sim.actor(e.actor)?.brain?.def; if (d && (d.stages || d.kind === 'brute')) { audio.fellDone(); this.director.win(MUSIC.dawn[0] - 2); } break; }
      case 'alerted': audio.growl(['guardian', 'brute', 'general', 'commander'].includes(sim.actor(e.actor)?.kind ?? '')); break;
      case 'suspicious': this.hear(at(e.actor), false, () => audio.wonder()); break;
      case 'stage': if (sim.actor(e.actor)?.kind === 'general') break; audio.growl(true); break;
      case 'resurrect': if (e.part === 'falls') { audio.hollowFalls(); rig.shake(0.6 * K); } else if (e.part === 'fills') audio.hollowFills(); else if (e.part === 'bursts') { this.hear(e.at, false, () => audio.hollowRises()); rig.impact('shock', 0, 0, K * 0.7); } break;
      case 'phase': audio.growl(true); audio.shock(); rig.shake(K); break;
      case 'heal': audio.heal(); break;
      case 'fell': audio.fall(); setUi({ hurt: 1 }); rig.snap(sim); break;
      case 'gate': audio.gate(e.phase === 'done'); if (e.phase === 'done') rig.shake(0.7 * K); break;
      case 'checkpoint': if (this.training) break; if (e.rest) { audio.shrine(); if (!sim.cutscene) this.toast('The ancestors keep your place'); } else { audio.kept(); this.toast('Checkpoint'); } this.after(0.1, () => this.store()); break;
      case 'lore': audio.lore(); this.input.release(); this.input.enabled = false; if (this.bot) break; setUi({ lore: LORE[e.id] }); break;
      case 'say': this.say(e.lines); break;
      case 'objective': setUi({ objective: e.text }); this.goalT = 0; break;
      case 'objectiveDone': { const d = { text: e.text, id: ++this.doneId }; setUi({ done: d }); this.after(3.4, () => { if (ui().done === d) setUi({ done: null }); }); if (!sim.inCombat) audio.kept(); break; }
      case 'text': this.waiting = e.id; this.waitT = e.id === 'hunter' ? 2.2 : 0.6; break;
      case 'place': { const p = { title: e.title, subtitle: e.subtitle }; setUi({ place: p }); this.after(4.6, () => { if (ui().place === p) setUi({ place: null }); }); break; }
      case 'hint': this.hint(e.text); break;
      case 'cutscene': if (!e.on && e.skipped) { this.queue = []; this.lineT = 0; this.audio.hush(); setUi({ place: null }); } { const card = NAME_CARDS[e.id]; if (card && e.on) this.after(card.at, () => { if (this.sim.cutscene) setUi({ nameCard: card }); }); if (card && !e.on) this.after(0.8, () => setUi({ nameCard: null })); } break;
      case 'playerDeath': audio.died(); this.after(1.1, () => { if (sim.hero.state.name === 'dead') { setUi({ screen: 'dead', subtitle: null }); this.input.release(); this.input.enabled = false; } }); this.queue = []; break;
      case 'end': this.waiting = 'whispering'; this.waitT = 1.2; break;
    }
  }
  private toast(text: string) { setUi({ toast: text }); this.after(3.3, () => { if (ui().toast === text) setUi({ toast: null }); }); }
  dispose() { this.input?.dispose(); this.sim?.dispose(); }
}
export const game = new Game();
