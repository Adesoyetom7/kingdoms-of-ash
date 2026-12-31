/**
 * Animation lab: lays one clip out as a strip of poses. Open /lab.html?kind=ade&attack=light1 while `npm run dev`
 * is running. Other options: state=roll..., speed=4.3, n=8, side=1, zoom=1.
 */
import { AmbientLight, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { ATTACKS } from '../src/config/attacks';
import { ENEMIES } from '../src/config/enemies';
import { createBrain } from '../src/sim/enemy';
import type { Simulation } from '../src/sim/simulation';
import type { Actor, StateName } from '../src/sim/types';
import { CharacterView } from '../src/render/character/CharacterView';
import { loadClipSet } from '../src/render/character/glb/clipLibrary';
import { loadModels } from '../src/render/character/glb/model';
import type { Kind } from '../src/render/character/clips';

const q = new URLSearchParams(location.search);
const kind = (q.get('kind') ?? 'ade') as Kind, n = Number(q.get('n') ?? 8), attack = q.get('attack'), state = q.get('state') as StateName | null, speed = Number(q.get('speed') ?? 0);
const dur = Number(q.get('dur') ?? 1), variant = Number(q.get('variant') ?? 0), ready = q.get('ready') !== '0', side = Number(q.get('side') ?? 0.55), zoom = Number(q.get('zoom') ?? 1), strafe = Number(q.get('strafe') ?? 0);
const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; document.body.append(r.domElement);
const scene = new Scene(); scene.background = new Color(0x8a8078);
const sun = new DirectionalLight(0xffe0b8, 3.2); sun.position.set(6, 9, 8); sun.castShadow = true; sun.shadow.camera.left = -12; sun.shadow.camera.right = 12; sun.shadow.mapSize.set(2048, 2048); scene.add(sun, new HemisphereLight(0xb8c4d8, 0x5a4636, 1.6), new AmbientLight(0xffffff, 0.3));
const floor = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: 0x6b6158 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor, new GridHelper(60, 60, 0x444444, 0x555555));
const scale = kind === 'ade' ? 1 : ENEMIES[kind].scale, gap = 1.75 * scale;
const cam = new PerspectiveCamera(24, innerWidth / innerHeight, 0.1, 200);
const sim = { inCombat: ready, frozen: false, player: { lockId: null }, physics: { groundBelow: () => 0 } } as unknown as Simulation;
const only = q.get('builtin') ? [] : [kind];
await loadModels(r, undefined, only as Kind[]);
if (q.get('clip')) await loadClipSet(kind, { [q.get('slot') ?? 'idle']: { file: q.get('clip')!, clip: q.get('name') ?? undefined, hit: q.get('hit') ? Number(q.get('hit')) : undefined } } as never);
const wind = new Vector3(1.4, 0, 0.6), sideways = side > 0.9;
for (let i = 0; i < n; i++) {
  const v = new CharacterView(kind, scale), px = (i - (n - 1) / 2) * gap;
  const at = attack ? ATTACKS[attack] : undefined, D = at ? at.windup + at.active + at.recovery : dur;
  const pos = { x: sideways ? 0 : px, y: 0, z: sideways ? px : 0 };
  const a = { id: 1, faction: kind === 'ade' ? 'player' : 'enemy', kind, pos, prev: { ...pos }, yaw: 0, prevYaw: 0, vx: strafe, vz: speed, grounded: true, height: 1.8, radius: 0.4, state: { name: 'move', t: 0, dur: Infinity } } as unknown as Actor;
  if (kind !== 'ade') { a.brain = createBrain(ENEMIES[kind], { id: 'x', kind, x: 0, z: 0, yaw: 0, behaviour: 'idle' }); a.brain.mode = ready ? 'positioning' : 'idle'; }
  for (let k = 0; k < 40 + (speed || strafe ? i * 4 : 0); k++) v.update(a, sim, 1 / 60, 0, wind, false);
  if (at || state) {
    a.state = { name: at ? 'attack' : state!, t: 0, dur: D, attack: at, variant, dirX: 0, dirZ: 1, link: { kind: q.get('link') ?? 'leap' } as never };
    const T = (D * (i + (n > 1 ? 0 : 0.5))) / Math.max(1, n - 1);
    for (let t = 0; t < T; t += 1 / 60) { a.state.t = t; v.update(a, sim, 1 / 60, 0, wind, false); }
  }
  scene.add(v.root, v.worldParts);
}
import('three/examples/jsm/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => { scene.environment = new PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.5; r.render(scene, cam); document.title = 'ready'; });
const dist = ((n * gap) / 2 / Math.tan((cam.fov * Math.PI) / 360) / cam.aspect / zoom) * 1.05 + 1;
const eyeY = Number(q.get('eye') ?? 1.1) * scale;
if (sideways) cam.position.set(-dist, eyeY + 0.7, 0); else cam.position.set(Math.sin(side) * dist, eyeY + 0.5, Math.cos(side) * dist * (q.get('back') ? -1 : 1));
cam.lookAt(0, eyeY * 0.86, 0);
