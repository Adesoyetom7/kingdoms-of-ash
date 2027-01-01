/**
 * Motion strips: /motion.html?do=light,light@0.4&from=0&to=1.5&n=12 plays real input through the real simulation and lays
 * Ade out frame by frame on a plain floor. Useful for judging a transition without playing to it.
 * do = comma list of input[@seconds[:held seconds]]; moves: w a s d (held), sprint, block, plus g.* calls through js=.
 */
import { AmbientLight, Color, DirectionalLight, GridHelper, HemisphereLight, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ATTACKS } from '../src/config/attacks';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { CharacterView } from '../src/render/character/CharacterView';
import { loadModels } from '../src/render/character/glb/model';
import { HeroView } from '../src/render/character/native/HeroView';
import { loadHero } from '../src/render/character/native/heroModel';
import { AshboundView } from '../src/render/character/native/ashboundView';
import { foeModel, loadAshbound, loadHeavies } from '../src/render/character/native/ashboundModel';
import { BODIES, type AshboundKind } from '../src/config/ashbound';
import type { NativeView } from '../src/render/character/native/nativeView';
import type { ActorView } from '../src/render/character/view';
import { Simulation } from '../src/sim/simulation';
import { setState } from '../src/sim/state';
import { Training, trainingLevel } from '../src/sim/training';
import { emptyInput, type ActionName } from '../src/sim/types';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.outputColorSpace = SRGBColorSpace; document.body.append(r.domElement);
const scene = new Scene(); scene.background = new Color(0x8a8078); scene.environment = new PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.6;
const sun = new DirectionalLight(0xffe8d0, 3); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); sun.shadow.mapSize.set(1024, 1024); scene.add(sun, sun.target, new HemisphereLight(0xb8c4d8, 0x5a4636, 1.4), new AmbientLight(0xffffff, 0.3));
const hero = await loadHero(r); if (!hero) throw new Error('no hero model');
const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND)), tr = new Training(sim), foeOn = q.has('foe');
tr.count = foeOn ? 1 : 0; if (q.get('foe')) tr.kind = q.get('foe') as never; if (foeOn) await loadModels(r, undefined, [tr.kind]); if (q.get('drill')) tr.drill = q.get('drill'); tr.reset();
const view = new HeroView(hero), views: [number, ActorView][] = [[sim.hero.id, view]], g = { sim, tr, setState, view, h: sim.hero, foe: sim.actors.find((a) => a.brain) };
if (g.foe) { await Promise.all([loadAshbound(r), loadHeavies(r)]); const ash = foeModel(g.foe.kind); views.push([g.foe.id, ash ? new AshboundView(ash, BODIES[g.foe.kind as AshboundKind]) : new CharacterView(g.foe.kind, g.foe.brain!.def.scale)]); g.foe.pos.x = g.h.pos.x; g.foe.pos.z = g.h.pos.z - num('gap', 2); sim.physics.place(g.foe); }
for (const [, v] of views) scene.add(v.root, v.worldParts);
const onFoe = q.get('on') === 'foe' && g.foe, star = (onFoe ? views[1][1] : view) as NativeView, lead = onFoe ? g.foe! : sim.hero; if (q.has('alone')) view.root.visible = false;
const grid = new GridHelper(60, 60, 0x333333, 0x666666); scene.add(grid); { const f = new (await import('three')).Mesh(new (await import('three')).PlaneGeometry(60, 60), new (await import('three')).MeshStandardMaterial({ color: 0x6b6158 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; f.position.y = -0.005; grid.add(f); }
Object.assign(window, { g, A: ATTACKS });
const acts = (q.get('do') ?? '').split(',').filter(Boolean).map((s) => { const [n, rest = '0'] = s.split('@'), [at, len = '0.05'] = rest.split(':'); return { n, at: +at, len: +len, done: false }; });
const cut = q.get('js')?.split('|') ?? [], calls = cut.map((s) => { const m = /^([\d.]+);(.*)$/s.exec(s); return { at: m ? +m[1] : 0, f: new Function('g', m ? m[2] : s), done: false }; });
const from = num('from', 0), to = num('to', 1.5), n = num('n', 12), cols = num('cols', 6), rows = Math.ceil(n / cols), side = num('side', 1.2), dist = num('dist', 6), eye = num('eye', 1), fix = q.has('fix'), W = innerWidth / cols, H = innerHeight / rows, cam = new PerspectiveCamera(num('fov', 26), W / H, 0.1, 200);
r.setScissorTest(true); r.autoClear = false; const wind = new Vector3(0.6, 0, 0.2), DIR: Record<string, [number, number]> = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
if (q.get('arm')) { sim.player.weapon = q.get('arm') as never; } const mark = q.get('mark')?.split(',').map(Number);
sim.hero.yaw = sim.hero.prevYaw = Math.PI; let shot = 0; const y0 = sim.hero.pos.y, F = num('fps', 60), look = new Vector3(), start = { ...sim.hero.pos }; const slide: number[] = [], strip: string[] = []; Object.assign(window, { slips: strip });
const paint = (t: number) => {
  const h = lead.pos; look.set(fix ? start.x : h.x, y0 + eye, fix ? start.z + num('shift', 0) : h.z); grid.position.set(Math.round(h.x), y0 - 0.03, Math.round(h.z)); sun.position.set(h.x + 3, h.y + 8, h.z - 2); sun.target.position.copy(h as never);
  if (q.has('hand')) view.weapon.hand.getWorldPosition(look);
  const a = side + (q.has('follow') ? lead.yaw - (onFoe ? 0 : Math.PI) : 0); cam.position.set(look.x + Math.sin(a) * dist, look.y + num('up', 0.4), look.z - Math.cos(a) * dist); cam.lookAt(look);
  const X = (shot % cols) * W, Y = innerHeight - (Math.floor(shot / cols) + 1) * H; r.setViewport(X, Y, W, H); r.setScissor(X, Y, W, H); r.clear(); r.render(scene, cam);
  const d = document.createElement('div'); d.textContent = `${t.toFixed(2)} ${lead.state.name}${onFoe ? ` ${lead.brain!.mode}` : ''} ${star.motion.playing.act} ${star.motion.playing.clip.slice(0, 16)} ${star.motion.playing.time.toFixed(2)}`; d.style.cssText = `position:absolute;left:${X + 4}px;top:${Math.floor(shot / cols) * H + 2}px;width:${W - 8}px;color:#fff;font:11px monospace`; document.body.append(d); shot++;
};
// How far the blade goes into a rough body made of capsules between bones: anything above zero is a pass through the figure.
const BODY: [string, string, number][] = [['Hips', 'Spine2', 0.12], ['Spine2', 'Neck', 0.1], ['Neck', 'Head', 0.07], ['LeftUpLeg', 'LeftLeg', 0.075], ['RightUpLeg', 'RightLeg', 0.075], ['LeftLeg', 'LeftFoot', 0.05], ['RightLeg', 'RightFoot', 0.05], ['LeftArm', 'LeftForeArm', 0.045], ['LeftForeArm', 'LeftHand', 0.035]];
const bone = (n: string) => star.root.getObjectByName(`mixamorig${n}`)!, A1 = new Vector3(), B1 = new Vector3(), P1 = new Vector3(), Q1 = new Vector3(), cuts: string[] = []; let worst = 0;
const clash = (t: number) => { star.weapon.measure(); let deep = 0, where = ''; for (const [a, b, rad] of BODY) { bone(a).getWorldPosition(A1); bone(b).getWorldPosition(B1).sub(A1); for (let k = 0; k <= 12; k++) { P1.lerpVectors(star.weapon.base, star.weapon.tip, k / 12); const u = Math.max(0, Math.min(1, Q1.subVectors(P1, A1).dot(B1) / B1.lengthSq())), d = rad - Q1.copy(A1).addScaledVector(B1, u).distanceTo(P1); if (d > deep) { deep = d; where = a; } } } if (deep > 0.02) cuts.push(`${t.toFixed(2)} ${star.motion.playing.act} ${where} ${(deep * 100).toFixed(0)}cm`); worst = Math.max(worst, deep); };
// How the legs read: whether the ankles pass each other sideways, how far a foot is twisted from the way its knee bends, the straightest knee, and the fastest any leg joint turns.
const LEG = ['Left', 'Right'].map((s) => ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map((b) => star.root.getObjectByName(`mixamorig${s}${b}`)!)), lastQ = LEG.map((l) => l.slice(0, 3).map((o) => o.quaternion.clone())), legLog: { t: number; gap: number; twist: number[]; bend: number[]; rate: number; who: string; name: string; feetYaw: number[]; hip: number }[] = [], V = () => new Vector3();
const measure = (t: number) => {
  const hipL = LEG[0][0].getWorldPosition(V()), hipR = LEG[1][0].getWorldPosition(V()), left = hipL.clone().sub(hipR).setY(0).normalize(), P = LEG.map((l) => l.map((o) => o.getWorldPosition(V())));
  const twist: number[] = [], bend: number[] = [], feetYaw: number[] = []; let rate = 0, who = '';
  P.forEach(([h, k, a, toe], i) => { const thigh = k.clone().sub(h).normalize(), shin = a.clone().sub(k).normalize(); bend.push(Math.round(thigh.angleTo(shin) * 57.3)); const fwd = thigh.clone().sub(shin).addScaledVector(shin, -thigh.dot(shin) + 1), foot = toe.clone().sub(a); foot.addScaledVector(shin, -foot.dot(shin)); const f = toe.clone().sub(a); feetYaw.push(Math.round(Math.atan2(f.x, f.z) * 57.3)); void fwd;
    const bendF = thigh.clone().addScaledVector(shin, -thigh.dot(shin)); twist.push(bend[i] > 14 ? Math.round(foot.angleTo(bendF) * 57.3) : 0);
    LEG[i].slice(0, 3).forEach((o, j) => { const z = o.quaternion.angleTo(lastQ[i][j]) * 57.3 * F; if (z > rate) { rate = z; who = `${i ? 'R' : 'L'}${['thigh', 'shin', 'foot'][j]}`; } lastQ[i][j].copy(o.quaternion); }); });
  let gap = 9; for (const A of [[1, 2], [2, 3]]) for (const B of [[1, 2], [2, 3]]) for (let x = 0; x <= 6; x++) for (let y = 0; y <= 6; y++) gap = Math.min(gap, P[0][A[0]].clone().lerp(P[0][A[1]], x / 6).distanceTo(P[1][B[0]].clone().lerp(P[1][B[1]], y / 6)));
  void left; legLog.push({ t: +t.toFixed(2), gap: +gap.toFixed(3), twist, bend, rate: Math.round(rate), who, name: star.motion.playing.act, feetYaw, hip: +(hipL.y - y0).toFixed(3) });
};
const feet = ['Left', 'Right'].map((s) => star.root.getObjectByName(`mixamorig${s}ToeBase`)!), last = feet.map(() => new Vector3()), now = new Vector3();
for (let i = 0; i <= Math.round((num('pre', 0.6) + to) * F); i++) {
  const t = i / F - num('pre', 0.6), inp = emptyInput(); inp.lookYaw = Math.PI; if (mark) inp.aim = { x: sim.hero.pos.x + mark[0], y: sim.hero.pos.y + mark[1], z: sim.hero.pos.z - mark[2] };
  for (const c of calls) if (!c.done && t >= c.at) { c.done = true; c.f(g); }
  for (const a of acts) { if (t < a.at) continue; const held = t < a.at + a.len; if (a.n in DIR) { if (held) { inp.moveX += DIR[a.n][0]; inp.moveZ += DIR[a.n][1]; } continue; } if (a.n === 'sprint') { inp.sprint ||= held; continue; } if (a.n === 'block') inp.blockHeld ||= held; if (a.n === 'heavy') inp.heavyHeld ||= held; if (!a.done) { a.done = true; inp.pressed[a.n as ActionName] = true; } }
  const m = Math.hypot(inp.moveX, inp.moveZ); if (m > 1) { inp.moveX /= m; inp.moveZ /= m; }
  const alpha = sim.advance(1 / F, inp); sim.drain(); for (const [id, v] of views) { const a = sim.actor(id); if (a) v.update(a, sim, (1 / F) * sim.timeScale * (a === sim.hero ? 1 : sim.clock.world), alpha, wind, a === sim.hero); }
  { const row = feet.map((f, k) => { f.getWorldPosition(now); return `${star.motion.plant & (1 << k) ? 'X' : '.'} ${(Math.hypot(now.x - last[k].x, now.z - last[k].z) * F).toFixed(1).padStart(5)} h${(now.y - y0).toFixed(2)}`; }); if (t > from) strip.push(`${t.toFixed(2)} ${row.join('   ')}`); }
  // How far each weight-bearing foot slips on the floor, in metres per second.
  feet.forEach((f, k) => { f.getWorldPosition(now); if (t > from && star.motion.plant & (1 << k)) slide.push(Math.hypot(now.x - last[k].x, now.z - last[k].z) * F); last[k].copy(now); });
  if (t >= from) clash(t); measure(t);
  if (shot < n && t >= from + ((to - from) * shot) / Math.max(1, n - 1) - 1e-6) paint(t);
}
slide.sort((a, b) => a - b); Object.assign(window, { result: { slipMedian: slide[slide.length >> 1], slip90: slide[Math.floor(slide.length * 0.9)], pos: sim.hero.pos, speed: Math.hypot(lead.vx, lead.vz), clash: cuts.length ? `${(worst * 100).toFixed(0)}cm in ${cuts.length}: ${cuts.filter((_, i) => i % 3 === 0).slice(0, 12).join('; ')}` : 'none' } });
{ const L = legLog.filter((x) => x.t > from), top = (f: (x: (typeof L)[0]) => number) => L.reduce((a, b) => (f(b) > f(a) ? b : a)), g = top((x) => -x.gap), w = top((x) => Math.max(...x.twist)), r = top((x) => x.rate), tw = L.flatMap((x) => x.twist).sort((a, b) => a - b); Object.assign(window, { legLog, legs: { closest: [g.gap, g.t], twist: [Math.max(...w.twist), w.t], twist90: tw[Math.floor(tw.length * 0.9)], jointSpeed: [r.rate, r.t, r.name], slip: [slide[slide.length >> 1], slide[Math.floor(slide.length * 0.9)], slide[slide.length - 1]].map((x) => +x.toFixed(2)) } }); }
document.title = 'ready';
