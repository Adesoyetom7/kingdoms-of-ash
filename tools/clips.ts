/** Clip inspector: /clips.html?clip=Reaping_Swing&n=12&from=0&to=3&side=0.6 lays one of Ade's own clips out as a strip. */
import { AmbientLight, AnimationMixer, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SkinnedMesh, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltf } from '../src/render/character/glb/gltf';
import { WEAPONS } from '../src/config/weapons';
import { WeaponSocket } from '../src/render/character/native/weaponSocket';
const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.outputColorSpace = SRGBColorSpace; document.body.append(r.domElement);
const scene = new Scene(); scene.background = new Color(0x8a8078);
const sun = new DirectionalLight(0xffe8d0, 3); sun.position.set(4, 8, 6); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 8, bottom: -8 }); sun.shadow.mapSize.set(4096, 2048); scene.add(sun, new HemisphereLight(0xb8c4d8, 0x5a4636, 1.4), new AmbientLight(0xffffff, 0.3));
const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js'); scene.environment = new PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.6;
const floor = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: 0x6b6158 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor, new GridHelper(80, 80, 0x444444, 0x555555));
const L = gltf(), g = await L.loadAsync(q.get('file') ?? (q.get('who') === 'ashbound' ? 'models/private/ashbound-soldier.glb' : 'models/private/ade-exile.glb')), sword = (await L.loadAsync('models/ade-oathkeeper.glb')).scene;
const who = q.get('who') === 'ashbound', kit = new Map(); const arm = q.get('weapon') as keyof typeof WEAPONS | null; if (arm) kit.set(arm, (await L.loadAsync(WEAPONS[arm].url)).scene); if (who) for (const id of ['ashboundBlade', 'fallenSunShield'] as const) kit.set(id, (await L.loadAsync(WEAPONS[id].url)).scene);
const V = (k: string) => q.get(k)?.split(',').map(Number) as [number, number, number] | undefined;
const name = q.get('clip'), clip = g.animations.find((c) => c.name === name), n = num('n', 12), from = num('from', 0), to = num('to', clip?.duration ?? 0), cols = num('cols', 6), gap = num('gap', 1.9), side = num('side', 0.6), rows = Math.ceil(n / cols), rowH = 2.35;
const w = innerWidth / cols, hh = innerHeight / rows, cam = new PerspectiveCamera(num('fov', 26), w / hh, 0.1, 100); r.setScissorTest(true); r.autoClear = false;
void gap; void rowH;
for (let i = 0; i < n; i++) {
  const o = clone(g.scene) as Object3D; o.traverse((m) => { if ((m as SkinnedMesh).isSkinnedMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
  if (arm) { const s = new WeaponSocket(o, kit, () => {}); s.equip(arm); const h = WEAPONS[arm].hand; s.fit({ ...h, position: V('sp') ?? h.position, blade: V('sf') ?? h.blade, flat: V('su') ?? h.flat }); }
  else if (who) for (const id of ['ashboundBlade', 'fallenSunShield'] as const) { const s = new WeaponSocket(o, kit, () => {}); s.equip(id); if (id === 'fallenSunShield') { const h = WEAPONS[id].hand; s.fit({ ...h, bone: q.get('sb') ?? h.bone, position: V('sp') ?? h.position, blade: V('sf') ?? h.blade, flat: V('su') ?? h.flat }); } }
  else if (q.get('sword') !== '0') { const s = new Object3D(); s.add(sword.clone(true)); const hand = o.getObjectByName('mixamorigRightHand')!; const p = (q.get('at') ?? '0.02,0.1,0.02').split(',').map(Number); s.position.set(p[0], p[1], p[2]);
    const z = new Vector3(0.72, 0.1, -0.68).normalize(), y = new Vector3(0, -1, 0), x = new Vector3().crossVectors(y, z).normalize(); y.crossVectors(z, x); const { Matrix4 } = await import('three'); s.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); hand.add(s); }
  const t = n > 1 ? from + ((to - from) * i) / (n - 1) : from; if (clip) { const m = new AnimationMixer(o); m.clipAction(clip).play(); m.setTime(Math.min(t, clip.duration - 1e-3)); }
  scene.add(o); o.updateMatrixWorld(true);
  const h = o.getObjectByName('mixamorigHips')!.getWorldPosition(new Vector3()), d = num('dist', 6.2), fx = q.get('fix') ? 0 : h.x, fz = q.get('fix') ? 0 : h.z, ey = num('eye', 1.0);
  cam.position.set(fx + Math.sin(side) * d, ey + num('up', 0.35), fz + Math.cos(side) * d); cam.lookAt(fx, ey, fz);
  const X = (i % cols) * w, Y = innerHeight - (Math.floor(i / cols) + 1) * hh; r.setViewport(X, Y, w, hh); r.setScissor(X, Y, w, hh); r.clear(); r.render(scene, cam); scene.remove(o);
  const lab = document.createElement('div'); lab.textContent = `${t.toFixed(2)}`; lab.style.cssText = `position:absolute;left:${X + 6}px;top:${Math.floor(i / cols) * hh + 4}px;color:#fff;font:14px monospace`; document.body.append(lab);
}
document.title = 'ready';
