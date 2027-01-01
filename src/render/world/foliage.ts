import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centreX, dropAt, noise2, pathHalfWidth, RAVINE, terrainHeight } from '../../level/terrain';
import type { LevelDef } from '../../level/types';
import { rng } from '../../sim/math';
import { edgeOf, type Placed } from '../../level/placement';
import { acaciaPads } from './architecture';
import { groundMix } from './backdrop';

const time = { value: 0 };
const flat = (x: number, z: number) => Math.hypot(terrainHeight(x + 0.4, z) - terrainHeight(x - 0.4, z), terrainHeight(x, z + 0.4) - terrainHeight(x, z - 0.4)) / 0.8;

let wild: { x: number; z: number; h: number; r: number }[] | null = null;
/** Acacias scattered over the banks and the far plateau, out of the way of play. */
export function wildTrees() {
  if (wild) return wild;
  const r = rng(303); wild = [];
  for (let i = 0; i < 900 && wild.length < 58; i++) {
    const z = 18 - r() * 160, side = r() < 0.55 ? -1 : 1, off = pathHalfWidth(z) + 4 + r() * (side < 0 ? 26 : 60), x = centreX(z) + side * off;
    if (Math.abs(x) > 108 || terrainHeight(x, z) < 1 || flat(x, z) > 0.75 || (z < RAVINE.near + 4 && z > RAVINE.far - 4) || wild.some((t) => Math.hypot(t.x - x, t.z - z) < 7)) continue;
    wild.push({ x, z, h: 5 + r() * 4.5, r: 0.45 + r() * 0.3 });
  }
  return wild;
}

/** Savannah grass, kept low: ankle high by the paths and never above the knee, so legs, blades and enemies stay in view. Each strip draws fewer tufts the farther it is from the camera. */
export function createGrass(density: number, level: LevelDef) {
  const group = new Group(), r = rng(77), blades: BufferGeometry[] = [], strips: { mesh: InstancedMesh; z: number; full: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const h = 0.13 + r() * 0.2, a = r() * 6.28, l = 0.04 + r() * 0.13, x = (r() - 0.5) * 0.34, z = (r() - 0.5) * 0.34, dx = Math.cos(a), dz = Math.sin(a), w = 0.0085, g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([x - dx * w, 0, z - dz * w, x + dx * w, 0, z + dz * w, x - dz * l * 0.35 - dx * w * 0.7, h * 0.6, z + dx * l * 0.35 - dz * w * 0.7, x + dx * w * 0.7 - dz * l * 0.35, h * 0.6, z + dx * l * 0.35 + dz * w * 0.7, x - dz * l, h, z + dx * l]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(Array.from({ length: 5 }, () => [-dz * 0.35, 0.93, dx * 0.35]).flat()), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); blades.push(g);
  }
  const geo = mergeGeometries(blades)!, mat = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.85 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vTip;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 iw = instanceMatrix[3].xyz; float gust = sin(uTime*1.1 + iw.x*0.22 + iw.z*0.17) * 0.5 + 0.5, sway = (sin(uTime*2.1 + iw.x*0.7 + iw.z*0.5) * 0.35 + 0.65) * gust + sin(uTime*5.3 + iw.x*2.1) * 0.08;
      vTip = clamp(position.y * 3.4, 0.0, 1.0); transformed.x += sway * position.y * position.y * 1.5; transformed.z += sway * position.y * position.y * 0.5;`);
    // Dark at the root, bright at the tip, and lit through from behind when the sun is ahead.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.42, 1.18, vTip);').replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = diffuseColor.rgb * vec3(0.07, 0.07, 0.06) * vTip * vTip;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), c = new Color(), gold = new Color(0x6f6b54), straw = new Color(0x5c5747), green = new Color(0x454d38), burnt = new Color(0x33302b), rot = level.structures.filter((s) => s.kind === 'corruption');
  const built = level.structures.filter((s): s is Placed => s.kind === 'asset');
  const blocked = level.structures.flatMap((s) => (s.kind === 'house' ? [[s.x, s.z, s.r + 0.3]] : s.kind === 'tower' || s.kind === 'pillar' ? [[s.x, s.z, s.r]] : []));
  for (let z0 = 22; z0 > -146; z0 -= 12) {
    const list: Matrix4[] = [], cols: Color[] = [], fieldy = z0 > -26 ? 1 : z0 > -80 ? 0.7 : 0.6;
    for (let i = 0; i < 4600 * density * fieldy; i++) {
      const z = z0 - r() * 12, w = pathHalfWidth(z), side = r() < 0.5 ? -1 : 1, x = centreX(z) + side * r() * (w + (side > 0 && dropAt(z) > 0.5 ? 1.4 : 9));
      if (z < RAVINE.near + 2 && z > RAVINE.far - 3) continue;
      const [gr, pv, bu, hot] = groundMix(x, z, rot); if (hot > 0.1 || pv > 0.4 || r() > gr * 1.15 || noise2(x * 0.33 + 20, z * 0.33) < 0.34 + r() * 0.16 || built.some((s) => Math.abs(s.z - z) < 9 && edgeOf(s, x, z) < -0.25 * s.scale) || flat(x, z) > 0.8 || blocked.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br)) continue;
      const patch = noise2(x * 0.2 + 8, z * 0.2), s = 0.75 + r() * 0.7, edge = Math.min(1, Math.abs(x - centreX(z)) / 7), tall = (0.6 + patch * 0.75) * (0.75 + r() * 0.5) * (0.7 + 0.55 * edge);
      list.push(m.compose(new Vector3(x, terrainHeight(x, z) - 0.03, z), q.setFromAxisAngle(up, r() * 6.28), new Vector3(s, s * tall, s)).clone());
      cols.push(c.copy(straw).lerp(gold, patch * 1.1).lerp(green, Math.min(1, Math.max(0, noise2(x * 0.09, z * 0.09 + 5) * 2.4 - 0.55)) * 0.85).lerp(burnt, bu * 0.7).multiplyScalar(0.8 + r() * 0.35).clone());
    }
    if (!list.length) continue;
    const im = new InstancedMesh(geo, mat, list.length); list.forEach((x, i) => { im.setMatrixAt(i, x); im.setColorAt(i, cols[i]); });
    im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); strips.push({ mesh: im, z: z0 - 6, full: list.length });
  }
  const sm = new MeshStandardMaterial({ color: 0x66645f, roughness: 1, flatShading: true }), stones = new InstancedMesh(new IcosahedronGeometry(0.12, 1), sm, 1100);
  for (let i = 0; i < 1100; i++) {
    let z = 12 - r() * 210; if (z < RAVINE.near + 3 && z > RAVINE.far - 4) z -= 30;
    const x = centreX(z) + (r() - 0.5) * 2 * (pathHalfWidth(z) + 2), s = 0.22 + r() ** 4 * 1.7;
    stones.setMatrixAt(i, m.compose(new Vector3(x, terrainHeight(x, z) + 0.01, z), q.setFromAxisAngle(new Vector3(r(), r(), r()).normalize(), r() * 6), new Vector3(s, s * 0.6, s * (0.7 + r() * 0.5))));
  }
  stones.receiveShadow = true; stones.frustumCulled = false; group.add(stones);
  return { group, update: (t: number, camZ: number) => { time.value = t; for (const s of strips) { const d = Math.abs(s.z - camZ); s.mesh.count = Math.ceil(s.full * (d < 16 ? 1 : d < 34 ? 0.62 : d < 60 ? 0.34 : 0.16)); } } };
}

/** One spray of small leaflets, drawn once. */
function leafTexture() {
  const cv = document.createElement('canvas'), S = 256; cv.width = cv.height = S; const g = cv.getContext('2d')!, r = rng(12);
  g.fillStyle = 'rgb(50,54,22)'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,0.004)'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.36, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, dir = r() * 6.28, L = 26 + r() * 26;
    g.strokeStyle = 'rgb(60,46,30)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - Math.cos(dir) * L, y - Math.sin(dir) * L); g.lineTo(x + Math.cos(dir) * L, y + Math.sin(dir) * L); g.stroke();
    for (let k = -1; k <= 1; k += 0.16) for (const s of [-1, 1]) { const px = x + Math.cos(dir) * L * k, py = y + Math.sin(dir) * L * k, v = 0.6 + r() * 0.7; g.fillStyle = `rgb(${(74 * v) | 0},${(82 * v) | 0},${(30 * v) | 0})`; g.save(); g.translate(px, py); g.rotate(dir + s * 1.15); g.beginPath(); g.ellipse(6.5, 0, 7.5, 2.7, 0, 0, 6.3); g.fill(); g.restore(); }
  }
  const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Leaves for every acacia, and low thorn bushes along the banks. */
export function createCanopies(level: LevelDef) {
  const r = rng(55), group = new Group(), geo = new PlaneGeometry(1, 1), mat = new MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, side: DoubleSide, roughness: 0.9 });
  geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1]), 3));
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 iw = instanceMatrix[3].xyz; transformed.xy += 0.035 * vec2(sin(uTime*1.7 + iw.x + position.y*3.0), sin(uTime*2.3 + iw.z + position.x*3.0));').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * normalize(vec3(0.0, 1.0, 0.0) + 0.45 * (mat3(instanceMatrix) * normal));');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (length(vViewPosition) < 1.5 + 1.6 * fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.0671, 0.00584))))) discard; // never a leaf across the lens\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.06, 1.0, 0.8), diffuseColor.rgb, 0.5) * 0.72;').replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = diffuseColor.rgb * vec3(0.05, 0.06, 0.04);');
  };
  const near: [Matrix4, Color][] = [], far: [Matrix4, Color][] = [], q = new Quaternion(), q2 = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
  const card = (out: [Matrix4, Color][], x: number, y: number, z: number, s: number, lie: number, tone: number, red = 0) => { q.setFromAxisAngle(Y, r() * 6.28).multiply(q2.setFromAxisAngle(X, -Math.PI / 2 * lie + (r() - 0.5) * 0.7)); out.push([new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(s, s, s)), red ? new Color(1.7 + tone, 0.3 + tone * 0.35, 0.55) : new Color(0.66 + tone * 0.7, 0.66 + tone * 0.7, 0.6 + tone * 0.6)]); };
  const crown = (t: { x: number; z: number; h: number; r: number }, out: [Matrix4, Color][], n: number, k: number, red = 0) => { for (const p of acaciaPads(t).pads) for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * p.r, up = (1 - (d / p.r) ** 2) * p.r * 0.3; card(out, p.x + Math.sin(a) * d, p.y + 0.15 + up * r(), p.z + Math.cos(a) * d, (0.9 + r() * 0.7) * k, 0.8, (r() - 0.35) * 0.5 + up * 0.12, red); } };
  for (const s of level.structures) if (s.kind === 'tree') crown(s, near, 44, 1);
  for (const [i, t] of wildTrees().entries()) crown(t, far, 13, 1.75, i % 9 === 4 ? 1 : 0); // here and there one of the red trees from the sheet
  for (let i = 0, n = 0; i < 1500 && n < 170; i++) {
    const z = 18 - r() * 160, side = r() < 0.6 ? -1 : 1, x = centreX(z) + side * (pathHalfWidth(z) * (0.8 + r() * 0.3) + r() * 6), y = terrainHeight(x, z);
    if ((z < RAVINE.near + 3 && z > RAVINE.far - 3) || y < -1 || flat(x, z) > 1.1 || level.structures.some((s) => 'x' in s && Math.hypot(s.x - x, s.z - z) < 3.4)) continue;
    const R = 0.4 + r() * 0.6, red = noise2(x * 0.11 + 40, z * 0.11) > 0.66 ? 1 : 0; n++; for (let k = 0; k < 11; k++) { const a = r() * 6.28, d = r() * R; card(far, x + Math.sin(a) * d, y + R * (0.2 + r() * 0.75), z + Math.cos(a) * d, 0.7 + r() * 0.6, 0.3 + r() * 0.4, red ? -0.3 + r() * 0.5 : -0.42 + (r() - 0.5) * 0.4, red); }
  }
  // Cover: dense thorn and reed, chest high, so it reads at a glance as somewhere to hide.
  for (const c of level.cover ?? []) for (let k = 0; k < 74; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * c.r * 0.95, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, up = 0.15 + r() * (1.1 - 0.45 * (d / c.r)); card(near, x, terrainHeight(x, z) + up, z, 0.6 + r() * 0.5, 0.1 + r() * 0.35, -0.16 + (r() - 0.5) * 0.3); }
  for (const [list, cast] of [[near, true], [far, false]] as const) { if (!list.length) continue; const im = new InstancedMesh(geo, mat, list.length); list.forEach(([mm, cc], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cc); }); im.castShadow = cast; im.receiveShadow = cast; im.frustumCulled = false; group.add(im); }
  return group;
}

/** Royal banner from the sheet: maroon cloth, gold border, the kingdom's rayed sun, a torn swallow tail. */
function bannerTexture() {
  const W = 256, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, r = rng(4);
  const base = g.createLinearGradient(0, 0, 0, H); base.addColorStop(0, '#7e2022'); base.addColorStop(0.7, '#651719'); base.addColorStop(1, '#3a1011'); g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,170,120,0.045)'; if (r() < 0.5) g.fillRect(r() * W, r() * H, 1, 5 + r() * 18); else g.fillRect(r() * W, r() * H, 5 + r() * 16, 1); }
  g.strokeStyle = '#b98a3e'; g.fillStyle = '#c79a4a'; g.lineWidth = 5; g.strokeRect(16, 14, W - 32, H + 40); g.lineWidth = 1.6; g.strokeRect(27, 25, W - 54, H + 40);
  const cx = W / 2, cy = 210; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, l = i % 4 === 0 ? 88 : i % 2 ? 48 : 66, w = i % 2 ? 4 : 7; g.beginPath(); g.moveTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.lineTo(cx + Math.cos(a + 1.57) * w + Math.cos(a) * 30, cy + Math.sin(a + 1.57) * w + Math.sin(a) * 30); g.lineTo(cx + Math.cos(a - 1.57) * w + Math.cos(a) * 30, cy + Math.sin(a - 1.57) * w + Math.sin(a) * 30); g.fill(); }
  g.lineWidth = 5; for (const q of [32, 17]) { g.beginPath(); g.arc(cx, cy, q, 0, 6.3); g.stroke(); } g.beginPath(); g.arc(cx, cy, 7, 0, 6.3); g.fill();
  g.lineWidth = 4; for (let k = 0; k < 3; k++) { const y = 390 + k * 34; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(44 + (i * (W - 88)) / 8, y + (i % 2 ? 15 : 0)); g.stroke(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,8,8,${0.05 + r() * 0.1})`; g.beginPath(); g.arc(r() * W, H * (0.45 + r() * 0.6), 8 + r() * 40, 0, 6.3); g.fill(); }
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(-5, H + 5); g.lineTo(-5, H - 60); for (let i = 0; i <= 26; i++) { const u = i / 26; g.lineTo(u * W, H - 30 - 130 * (1 - Math.abs(u - 0.5) * 2) - r() * 46); } g.lineTo(W + 5, H + 5); g.fill();
  for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(r() * W, H * (0.35 + r() * 0.5), 3 + r() * 9, 8 + r() * 26, (r() - 0.5) * 0.6, 0, 6.3); g.fill(); } for (const x of [0, W]) for (let y = 40; y < H; y += 22) { g.beginPath(); g.ellipse(x, y + r() * 14, 2 + r() * 8, 5 + r() * 9, 0, 0, 6.3); g.fill(); }
  const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createBanners(level: LevelDef) {
  const group = new Group(), mat = new MeshStandardMaterial({ map: bannerTexture(), side: DoubleSide, roughness: 0.92, alphaTest: 0.5 });
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat hg = 1.0 - uv.y, pn = uTime*2.1 + modelMatrix[3].x + modelMatrix[3].z; objectNormal = normalize(vec3(-0.5*hg*cos(pn*1.3 + uv.x*5.0), 0.45*hg*cos(pn + hg*4.0), 1.0));').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hang = 1.0 - uv.y, ph = uTime*2.1 + modelMatrix[3].x + modelMatrix[3].z; transformed.z += hang * (0.26*sin(ph + hang*4.0) + 0.13*sin(ph*1.3 + uv.x*5.0) + 0.18); transformed.x += hang*hang*0.14*sin(ph*0.7);'); };
  const geo = new PlaneGeometry(1.35, 3.3, 10, 22).translate(0, -1.65, 0);
  for (const s of level.structures) {
    if (s.kind !== 'banner') continue;
    const m = new Mesh(geo, mat), k = Math.min(1.5, s.h / 4.6); m.position.set(s.x, (s.y ?? terrainHeight(s.x, s.z)) + s.h - 0.28, s.z); m.rotation.y = s.yaw; m.scale.set(k, k, k); m.castShadow = true; group.add(m);
  }
  return group;
}
