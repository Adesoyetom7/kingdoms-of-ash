import { HalfFloatType, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { GameAudio } from './audio/audio';
import { HINTS, LINES, LORE, STORY, type Line } from './config/story';
import { PLAYER } from './config/tuning';
import { Input } from './input/input';
import { FALLEN_HOMELAND } from './level/fallenHomeland';
import { CameraRig } from './render/cameraRig';
import { loadAllClips } from './render/character/glb/clipLibrary';
import { loadSurfaces } from './render/world/materials';
import { loadModels } from './render/character/glb/model';
import { Stage } from './render/stage';
import { Bot } from './sim/bot';
import { alive } from './sim/combat';
import { dist2D } from './sim/math';
import { lockTarget } from './sim/player';
import { Simulation } from './sim/simulation';
import type { Actor, SimEvent } from './sim/types';
import { setUi, useUi } from './state/store';

const v = new Vector3();
const ui = () => useUi.getState();
const LINE = 3.4;

/** Conducts a frame: device input -> simulation -> events -> picture, sound and interface. */
export class Game {
  readonly audio = new GameAudio();
  sim!: Simulation; stage!: Stage; input!: Input; rig!: CameraRig;
  overlay: HTMLDivElement | null = null;
  bot: Bot | null = null;
  private queue: Line[] = []; private lineT = 0; private lineId = 0;
  private timers: { t: number; f: () => void }[] = [];
  private bars: HTMLDivElement[] = []; private dot: HTMLDivElement | null = null;
  private slowT = 0; private advised = false; private fpsT = 0; private fpsN = 0; private openT = 0; private ready = false; private wantRespawn = false;
  private hintsSeen = new Set<string>();

  async load(scene: Scene, gl: WebGLRenderer, cam: PerspectiveCamera) {
    const pause = () => new Promise<void>((r) => setTimeout(r, 16));
    setUi({ loadingText: 'Reading the land', progress: 0.05 }); await pause();
    this.sim = await Simulation.create(FALLEN_HOMELAND, (Math.random() * 1e9) | 0);
    this.stage = new Stage(this.sim);
    await Promise.all([loadSurfaces(), loadModels(gl, (u) => setUi({ loadingText: 'Calling the exile', progress: 0.05 + 0.1 * u })), loadAllClips()]);
    const steps = this.stage.steps(scene, gl);
    for (const [i, [text, run]] of steps.entries()) { setUi({ loadingText: text, progress: 0.15 + (0.65 * i) / steps.length }); await pause(); run(); }
    scene.add(this.stage.root);
    this.input = new Input(gl.domElement); this.rig = new CameraRig(cam);
    this.input.onPause = () => this.pause();
    this.stage.onStep = (a, sp) => { if (dist2D(a.pos, this.sim.hero.pos) < 16 && ui().screen === 'playing') this.audio.step(a.kind === 'brute', sp > 3); if (a.kind === 'brute' && dist2D(a.pos, this.sim.hero.pos) < 9) this.rig.shake(0.12); };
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
    this.audio.start(); this.audio.setVolume(ui().volume); this.audio.ui(); this.input.capture();
    setUi({ screen: 'playing', opening: 0 }); this.openT = 0; this.input.enabled = true;
  }
  private enterWorld() {
    setUi({ opening: -1 });
    this.input.yaw = Math.PI; this.rig.snap(this.sim); this.input.read(0);
    this.sim.progress.playCutscene('opening');
    this.after(6.6, () => setUi({ place: { title: STORY.chapter, subtitle: 'Kingdoms of Ash' } })); this.after(11, () => setUi({ place: null }));
    this.after(8, () => this.hint('move'));
  }
  pause() { if (ui().screen !== 'playing' || ui().lore || ui().opening >= 0) return; this.input.release(); this.input.enabled = false; this.audio.setPaused(true); setUi({ screen: 'paused' }); }
  resume() { this.input.enabled = true; this.input.capture(); this.audio.setPaused(false); setUi({ screen: 'playing' }); }
  closeLore() { if (!ui().lore) return; this.audio.ui(); setUi({ lore: null }); this.input.enabled = true; this.input.capture(); }
  respawn() { if (!this.sim.canRespawn) { this.wantRespawn = this.sim.hero.state.name === 'dead'; return; } this.wantRespawn = false; this.sim.respawn(); this.rig.snap(this.sim); this.input.yaw = this.sim.hero.yaw; this.input.pitch = 0.12; this.input.enabled = true; this.input.capture(); setUi({ screen: 'playing', boss: null, hurt: 0 }); }

  private after(t: number, f: () => void) { this.timers.push({ t, f }); }
  private say(key: string) { this.queue.push(...LINES[key]); }
  private hint(key: string) { if (this.hintsSeen.has(key)) return; this.hintsSeen.add(key); setUi({ hint: HINTS[key] }); const h = HINTS[key]; this.after(9, () => { if (ui().hint === h) setUi({ hint: null }); }); }

  // ---- Frame ----
  update(dt: number, cam: PerspectiveCamera, viewportH: number) {
    if (!this.ready) return;
    dt = Math.min(dt, 0.1);
    const { sim, rig, stage } = this, s = ui();
    this.fpsT += dt; this.fpsN++; if (this.fpsT > 0.5) {
      const fps = this.fpsN / this.fpsT; setUi({ fps: Math.round(fps) });
      // Never lowers sharpness by itself. It only tells the player where the setting is.
      this.slowT = fps < 42 && s.screen === 'playing' ? this.slowT + this.fpsT : 0;
      if (this.slowT > 5 && !this.advised && s.quality === 'high') { this.advised = true; this.toast('Running slowly? Pause and set Graphics to Performance'); }
      this.fpsT = 0; this.fpsN = 0; }
    this.audio.update(dt);

    if (s.screen === 'title') { rig.title(dt); stage.update(dt, 1, cam, viewportH, dt); return; }
    if (s.opening >= 0) {
      this.openT += dt; const i = Math.floor(this.openT / LINE), skip = this.input.read(dt).pressed;
      if (this.openT > 0.5 && (skip.light || skip.interact || skip.dodge)) this.openT = (i + 1) * LINE;
      const n = Math.floor(this.openT / LINE);
      if (n >= STORY.opening.length) this.enterWorld(); else setUi({ opening: n });
      return;
    }
    const live = s.screen === 'playing' || s.screen === 'dead' || s.screen === 'ended';
    if (!live || s.lore) { stage.update(dt, 1, cam, viewportH, 0); return; }

    const slow = sim.hero.state.name === 'dead' ? 0.6 : 1;
    const input = this.input.read(dt); let alpha = 1;
    if (this.bot) { let left = Math.min(dt, 0.083); while (left > 0) { alpha = sim.advance(1 / 60, this.bot.next()); left -= 1 / 60; } if (!lockTarget(sim)) this.input.yaw += Math.atan2(Math.sin(sim.hero.yaw - this.input.yaw), Math.cos(sim.hero.yaw - this.input.yaw)) * Math.min(1, dt * 2); }
    else alpha = sim.advance(dt * slow, input);
    for (const e of sim.drain()) { this.onEvent(e); stage.onEvent(e); }
    if (this.sim.hero.state.name !== 'dead' && s.screen === 'dead') setUi({ screen: 'playing', hurt: 0 });

    if (this.wantRespawn) this.respawn();
    rig.update(dt, alpha, sim, this.input);
    // Effects and cloth share the game's sense of time, including slow motion.
    stage.update(dt, alpha, cam, viewportH, dt * sim.timeScale);
    this.words(dt);
    this.hud(dt, cam);
  }

  private words(dt: number) {
    for (const t of [...this.timers]) if ((t.t -= dt) <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t.f(); }
    this.lineT -= dt;
    if (this.lineT > 0) return;
    const l = this.queue.shift();
    if (l) { this.lineT = l.time; setUi({ subtitle: { who: l.who, text: l.text, id: ++this.lineId } }); } else if (ui().subtitle) setUi({ subtitle: null });
  }

  private hud(dt: number, cam: PerspectiveCamera) {
    const { sim } = this, h = sim.hero, p = sim.player, boss = sim.actors.find((a) => a.brain?.def.phases && a.brain.mode === 'combat' && alive(a));
    const pr = sim.progress.prompt();
    const cur = ui();
    const prompt = pr ? (cur.prompt?.text === pr.text && cur.prompt.blocked === !!pr.blocked ? cur.prompt : { text: pr.text, blocked: !!pr.blocked }) : null;
    setUi({
      hp: h.hp / h.maxHp, stamina: p.stamina / PLAYER.maxStamina, heals: p.heals, focus: p.focus > 0, exhausted: p.exhausted, prompt, letterbox: !!sim.cutscene || h.state.name === 'execute', hurt: Math.max(0, cur.hurt - dt * 1.6),
      boss: boss && !sim.cutscene ? { name: boss.name, hp: boss.hp / boss.maxHp, posture: boss.posture / boss.maxPosture, phase: boss.brain!.phase, phases: boss.brain!.def.phases!.length } : null,
    });
    this.audio.setIntensity(sim.inCombat && h.state.name !== 'dead' ? (boss ? 1 : 0.7) : 0, !!boss);
    this.markers(cam);
  }

  /** Floating enemy bars and the lock-on mark are moved directly; React never sees them. */
  private markers(cam: PerspectiveCamera) {
    const o = this.overlay; if (!o) return;
    if (!this.dot) {
      this.dot = document.createElement('div'); this.dot.className = 'lock'; o.append(this.dot);
      for (let i = 0; i < 4; i++) { const b = document.createElement('div'); b.className = 'bar'; b.innerHTML = '<i></i><u></u>'; o.append(b); this.bars.push(b); }
    }
    const w = o.clientWidth, h = o.clientHeight, { sim } = this;
    const place = (el: HTMLElement, x: number, y: number, z: number) => { v.set(x, y, z).project(cam); if (v.z > 1) return false; el.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px)`; return true; };
    const t = sim.cutscene ? null : lockTarget(sim);
    this.dot.style.opacity = t && sim.hero.state.name !== 'execute' && place(this.dot, t.pos.x, t.pos.y + t.height * 0.62, t.pos.z) ? '1' : '0';
    const foes = sim.actors.filter((a) => a.brain && !a.brain.def.phases && alive(a) && a.brain.mode === 'combat' && dist2D(a.pos, sim.hero.pos) < 18).slice(0, 4) as Actor[];
    this.bars.forEach((b, i) => {
      const e = foes[i]; if (!e || sim.cutscene || !place(b, e.pos.x, e.pos.y + e.height + 0.32, e.pos.z)) { b.style.opacity = '0'; return; }
      b.style.opacity = e.state.name === 'executed' ? '0' : '1'; b.classList.toggle('broken', e.state.name === 'broken');
      (b.children[0] as HTMLElement).style.setProperty('--v', String(Math.max(0, e.hp / e.maxHp))); (b.children[1] as HTMLElement).style.setProperty('--v', String(e.posture / e.maxPosture));
    });
  }

  private onEvent(e: SimEvent) {
    const { audio, rig, sim } = this, me = sim.hero.id;
    switch (e.type) {
      case 'swing': audio.swing(e.heavy); break;
      case 'hit':
        if (e.target === me) { audio.hurt(); rig.shake(e.heavy ? 0.85 : 0.5); rig.punch(e.dirX, e.dirZ, 0.14); setUi({ hurt: 1 }); }
        else { audio.hit(e.heavy); rig.shake(e.heavy ? 0.45 : 0.2); rig.punch(e.dirX, e.dirZ, e.heavy ? 0.1 : 0.045); }
        break;
      case 'blocked': audio.block(); rig.shake(0.3); break;
      case 'parried': audio.parry(); rig.shake(0.42); break;
      case 'guardBreak': audio.break(); rig.shake(0.7); break;
      case 'postureBreak': audio.break(); rig.shake(0.5); break;
      case 'perfectDodge': audio.perfect(); break;
      case 'dodge': case 'traverse': audio.dodge(); break;
      case 'shock': audio.shock(); rig.shake(0.8); break;
      case 'executeImpact': audio.execute(e.final); rig.shake(e.final ? 1 : 0.75); break;
      case 'death': audio.death(); break;
      case 'alerted': audio.growl(sim.actor(e.actor)?.kind === 'guardian'); break;
      case 'phase': audio.growl(true); audio.shock(); rig.shake(1); break;
      case 'heal': audio.heal(); break;
      case 'fell': audio.fall(); setUi({ hurt: 1 }); rig.snap(sim); break;
      case 'gate': audio.gate(e.phase === 'done'); if (e.phase === 'done') rig.shake(0.7); break;
      case 'checkpoint': if (e.rest) { audio.shrine(); this.toast('The ancestors keep your place'); } else this.toast('Checkpoint'); break;
      case 'lore': audio.lore(); this.input.release(); this.input.enabled = false; if (this.bot) break; setUi({ lore: LORE[e.id] }); break;
      case 'say': this.say(e.lines); break;
      case 'objective': setUi({ objective: e.text }); break;
      case 'place': { const p = { title: e.title, subtitle: e.subtitle }; setUi({ place: p }); this.after(4.6, () => { if (ui().place === p) setUi({ place: null }); }); break; }
      case 'hint': this.hint(e.text); break;
      case 'cutscene': if (e.id === 'guardian-intro' && e.on) this.after(5.4, () => setUi({ nameCard: { name: 'The Exiled Guardian', line: 'Elite of the Fallen Palace' } })); if (e.id === 'guardian-intro' && !e.on) this.after(0.8, () => setUi({ nameCard: null })); break;
      case 'playerDeath': audio.died(); this.after(1.1, () => { if (sim.hero.state.name === 'dead') { setUi({ screen: 'dead', subtitle: null }); this.input.release(); this.input.enabled = false; } }); this.queue = []; break;
      case 'victory': audio.victory(); this.input.release(); this.input.enabled = false; setUi({ screen: 'ended' }); break;
    }
  }
  private toast(text: string) { setUi({ toast: text }); this.after(3.3, () => { if (ui().toast === text) setUi({ toast: null }); }); }
  dispose() { this.input?.dispose(); this.sim?.dispose(); }
}
export const game = new Game();
