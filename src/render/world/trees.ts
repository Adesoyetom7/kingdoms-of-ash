import { BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { centreX, inRavine, noise2, pathHalfWidth, terrainHeight } from '../../level/terrain';
import type { LevelDef } from '../../level/types';
import { rng } from '../../sim/math';
import { SUN } from './backdrop';
import { L, type Batch, type Look } from './batch';

/**
 * Trees of the region, grown rather than placed: a trunk, limbs that bend and divide, and leaves only where a limb ends.
 * kit.ts takes the wood, this file draws the leaves, and both grow the same tree from the same numbers.
 */
export type Species = 'acacia' | 'baobab' | 'bare';
export interface TreeAt { x: number; z: number; h: number; r: number; form?: Species }
/** A bunch of leaves: where, how wide, how deep, and the middle of the crown it belongs to, which decides how light falls on it. */
interface Bunch { at: Vector3; r: number; d: number; heart: Vector3 }
interface Limb { line: Vector3[]; r0: number; r1: number; sides: number; fine?: boolean }
interface Grown { limbs: Limb[]; bunches: Bunch[] }

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), grown = new Map<string, Grown>();

export function grow(t: TreeAt): Grown {
  const key = `${t.x},${t.z}`, had = grown.get(key); if (had) return had;
  const r = rng(Math.floor(Math.abs(t.x * 131 + t.z * 77)) + 5), y = terrainHeight(t.x, t.z), limbs: Limb[] = [], bunches: Bunch[] = [], form = t.form ?? 'acacia', bend = (k: number) => (r() - 0.5) * k;
  if (form === 'baobab') {
    const R = t.r * 1.25, top = t.h * 0.56, heart = V(t.x, y + t.h * 0.7, t.z), n = 8 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r() * 0.5, out = t.h * (0.2 + r() * 0.16), up = t.h * (0.16 + r() * 0.24), s = V(t.x + Math.sin(a) * R * 0.5, y + top * (0.86 + r() * 0.12), t.z + Math.cos(a) * R * 0.5), e = V(t.x + Math.sin(a) * (R * 0.5 + out), y + top + up, t.z + Math.cos(a) * (R * 0.5 + out));
      const m = s.clone().lerp(e, 0.5).add(V(Math.sin(a) * out * 0.16, -up * 0.16, Math.cos(a) * out * 0.16)); limbs.push({ line: [s, m, e], r0: R * (0.3 + r() * 0.1), r1: R * 0.09, sides: 7 });
      for (let k = 0; k < 3; k++) {
        const b = a + (k - 1) * 0.75 + bend(0.5), tip = e.clone().add(V(Math.sin(b) * t.h * 0.1, t.h * (0.02 + r() * 0.1), Math.cos(b) * t.h * 0.1)), mid = e.clone().lerp(tip, 0.5).add(V(bend(0.3), -0.12, bend(0.3)));
        limbs.push({ line: [m.clone().lerp(e, 0.7), mid, tip], r0: R * 0.1, r1: 0.02, sides: 4, fine: true }); if (r() < 0.72) bunches.push({ at: tip, r: t.h * (0.055 + r() * 0.035), d: t.h * 0.04, heart });
      }
    }
  } else {
    const R = t.r * 0.56, lean = V(bend(1.5), 0, bend(1.5)), fork = t.h * (0.26 + r() * 0.12), foot = V(t.x, y - 0.35, t.z), head = V(t.x + lean.x, y + fork, t.z + lean.z), span = t.h * (0.46 + r() * 0.12), heart = V(t.x + lean.x, y + t.h * 0.62, t.z + lean.z), n = 3 + Math.floor(r() * 2);
    limbs.push({ line: [foot, foot.clone().lerp(head, 0.5).add(V(bend(0.5), 0, bend(0.5))), head], r0: R * 1.18, r1: R * 0.78, sides: 10 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + r(); limbs.push({ line: [V(t.x + Math.sin(a) * R * 2.1, y - 0.25, t.z + Math.cos(a) * R * 2.1), V(t.x + Math.sin(a) * R * 1.05, y + 0.14, t.z + Math.cos(a) * R * 1.05), V(t.x + Math.sin(a) * R * 0.35, y + fork * 0.5, t.z + Math.cos(a) * R * 0.35)], r0: R * 0.2, r1: R * 0.34, sides: 5, fine: true }); }
    for (let i = 0; i < n; i++) {
      // Up first, then out: the limbs of a thorn tree hold its roof like the ribs of a parasol.
      const a = (i / n) * 6.283 + bend(0.9), out = span * (0.5 + r() * 0.2), e = V(head.x + Math.sin(a) * out, y + t.h * (0.72 + r() * 0.06), head.z + Math.cos(a) * out), m = head.clone().lerp(e, 0.5).add(V(-Math.sin(a) * out * 0.1 + bend(0.5), -t.h * 0.015, -Math.cos(a) * out * 0.1 + bend(0.5)));
      limbs.push({ line: [head.clone().add(V(0, -0.25, 0)), m, e], r0: R * 0.52, r1: R * 0.24, sides: 7 });
      for (let k = 0; k < 4; k++) {
        const b = a + (k - 1.5) * 0.62 + bend(0.4), d = span * (k === 1 ? 0.2 : 0.34 + r() * 0.24), tip = V(e.x + Math.sin(b) * d, 0, e.z + Math.cos(b) * d), far = Math.hypot(tip.x - head.x, tip.z - head.z) / span; tip.y = y + t.h * (0.985 - 0.13 * far * far + bend(0.05));
        const mid = e.clone().lerp(tip, 0.5).add(V(bend(0.4), -0.1, bend(0.4))); limbs.push({ line: [e.clone().lerp(m, 0.12), mid, tip], r0: R * 0.2, r1: R * 0.05, sides: 5 }); if (form === 'bare' && r() < 0.8) { limbs.push({ line: [mid, mid.clone().add(V(bend(1.4), 0.5, bend(1.4))), mid.clone().add(V(bend(2.4), 0.8 + r() * 0.5, bend(2.4)))], r0: R * 0.1, r1: 0.015, sides: 4, fine: true }); continue; }
        for (let j = 0; j < 3; j++) { const c = r() * 6.28; limbs.push({ line: [mid.clone().lerp(tip, 0.4), mid.clone().lerp(tip, 0.8).add(V(bend(0.3), 0.05, bend(0.3))), tip.clone().add(V(Math.sin(c) * t.h * 0.09, 0.06, Math.cos(c) * t.h * 0.09))], r0: R * 0.08, r1: 0.012, sides: 3, fine: true }); }
        bunches.push({ at: tip, r: t.h * (0.12 + r() * 0.05), d: t.h * 0.032, heart });
      }
    }
    if (form !== 'bare') for (let i = 0; i < 2; i++) bunches.push({ at: V(head.x + bend(span * 0.6), y + t.h * 0.97, head.z + bend(span * 0.6)), r: t.h * 0.13, d: t.h * 0.03, heart });
  }
  const out = { limbs, bunches }; grown.set(key, out); return out;
}

/** A round limb that follows a bent line and thins towards its end. `flute` cuts the folds of an old trunk. */
function tube(line: Vector3[], radius: (u: number) => number, sides: number, rings: number, flute?: (a: number, u: number) => number) {
  const curve = new CatmullRomCurve3(line), pos: number[] = [], idx: number[] = [], f = V(0, 0, 0), s = V(0, 0, 0), n = V(0, 0, 0), p = V(0, 0, 0);
  for (let i = 0; i <= rings; i++) {
    const u = i / rings; curve.getPoint(u, p); curve.getTangent(u, f); s.set(0, 0, 1).cross(f); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); n.copy(f).cross(s).normalize(); const R = radius(u);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * 6.283185, q = R * (flute ? flute(a, u) : 1), c = Math.cos(a) * q, d = Math.sin(a) * q; pos.push(p.x + s.x * c + n.x * d, p.y + s.y * c + n.y * d, p.z + s.z * c + n.z * d); }
    if (i < rings) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const BARK: Look = { color: 0x54483c, kind: 'wood' }, GREY: Look = { color: 0x7b6d60, kind: 'cliff' };
/** The wood of a tree. Trees in the distance go without the finest twigs. */
export function timber(b: Batch, t: TreeAt, detail = true) {
  const { limbs } = grow(t), y = terrainHeight(t.x, t.z), look = t.form === 'baobab' ? GREY : t.form === 'bare' ? L.char : BARK;
  if (t.form === 'baobab') {
    const R = t.r * 1.25, top = t.h * 0.56, ph = t.x * 1.7;
    b.add(tube([V(t.x, y - 0.5, t.z), V(t.x + 0.1, y + top * 0.5, t.z), V(t.x, y + top, t.z + 0.1), V(t.x, y + top * 1.12, t.z)], (u) => R * (u < 0.1 ? 1.22 - u * 2 : 1.02 + Math.sin(Math.min(1, u * 1.25) * 3.1) * 0.12 - Math.max(0, u - 0.5) * 1.15) * (u > 0.97 ? 0.6 : 1), detail ? 26 : 12, detail ? 16 : 7, (a, u) => 1 + (0.055 * Math.sin(a * 7 + ph + u * 1.4) + 0.045 * Math.sin(a * 4 - ph)) * (1 - u * 0.5)), look, {}, 0.12);
  }
  for (const m of limbs) { if (!detail && m.fine && m.sides < 5) continue; b.add(tube(m.line, (u) => m.r0 + (m.r1 - m.r0) * u, detail ? m.sides : Math.max(3, Math.ceil(m.sides * 0.55)), detail ? (m.fine ? 3 : 6) : 3), look); }
}

let wild: TreeAt[] | null = null;
const flat = (x: number, z: number) => Math.hypot(terrainHeight(x + 0.4, z) - terrainHeight(x - 0.4, z), terrainHeight(x, z + 0.4) - terrainHeight(x, z - 0.4)) / 0.8;
/** Trees over the banks and the far plateau, out of the way of play: mostly thorn trees in loose groves, a baobab standing alone, and some the fire left bare. */
export function wildTrees() {
  if (wild) return wild;
  const r = rng(303); wild = [];
  for (let i = 0; i < 5200 && wild.length < 118; i++) {
    const z = 18 - r() * 452, side = r() < 0.55 ? -1 : 1, off = pathHalfWidth(z) + 4.5 + r() ** 1.5 * (side < 0 ? 34 : 62), x = centreX(z) + side * off, groves = noise2(x * 0.045 + 9, z * 0.045);
    const k = r(), form: Species = k < 0.11 ? 'baobab' : k < 0.25 ? 'bare' : 'acacia', gap = form === 'baobab' ? 12 : 6.5;
    if (Math.abs(x) > 106 || groves < 0.42 || terrainHeight(x, z) < 1 || flat(x, z) > 0.75 || inRavine(z, 4) || wild.some((t) => Math.hypot(t.x - x, t.z - z) < gap)) continue;
    wild.push(form === 'baobab' ? { x, z, h: 9 + r() * 4, r: 1.3 + r() * 0.5, form } : { x, z, h: 5.5 + r() * 4.5, r: 0.5 + r() * 0.35, form });
  }
  return wild;
}

/** A spray of leaves, drawn once. `fine`: the feathered leaf of a thorn tree; otherwise the hand-shaped leaf of a baobab. Only light and dark: the colour comes from each bunch. */
function leaves(fine: boolean) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!, r = rng(fine ? 12 : 31);
  g.fillStyle = 'rgba(96,98,84,0.004)'; g.fillRect(0, 0, S, S);
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${(178 * v) | 0},${(182 * v) | 0},${(150 * v) | 0})`; g.beginPath(); g.ellipse(l * 0.5, 0, l * 0.5, w, 0, 0, 6.3); g.fill(); g.restore(); };
  const stem = (x0: number, y0: number, x1: number, y1: number, w: number) => { g.strokeStyle = 'rgb(92,78,62)'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 16, (y0 + y1) / 2 + (r() - 0.5) * 16, x1, y1); g.stroke(); };
  for (let i = 0; i < (fine ? 21 : 13); i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.35, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, dir = a + (r() - 0.5) * 2; if (i < 9) stem(S / 2, S / 2, x, y, 2.2);
    if (fine) { const l = 22 + r() * 16; stem(x - Math.cos(dir) * l, y - Math.sin(dir) * l, x + Math.cos(dir) * l, y + Math.sin(dir) * l, 1.1); for (let k = -1; k <= 1; k += 0.125) for (const s of [-1, 1]) leaf(x + Math.cos(dir) * l * k, y + Math.sin(dir) * l * k, dir + s * (1.15 - k * 0.25), 11 - Math.abs(k) * 4, 2.3, 0.5 + r() * 0.5); }
    else for (let k = 0; k < 6; k++) leaf(x, y, dir + (k - 2.5) * 0.52, 22 + r() * 9, 5.2, 0.5 + r() * 0.5);
  }
  const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

const sway = { value: 0 };
/** Leaves take the light of the crown they belong to, not of the little card they are painted on: bright above, dark within, and lit through where the sky is behind them. */
function leafMaterial(fine: boolean) {
  const m = new MeshStandardMaterial({ map: leaves(fine), alphaTest: 0.38, side: DoubleSide, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sway; s.uniforms.uSun = { value: SUN };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 aCrown; varying vec3 vCrown; varying float vDeep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 iw = instanceMatrix[3].xyz; vCrown = normalize(aCrown.xyz); vDeep = aCrown.w; transformed.xy += 0.03 * vec2(sin(uTime*1.3 + iw.x + position.y*3.0), sin(uTime*1.9 + iw.z + position.x*3.0));')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * normalize(aCrown.xyz + 0.35 * (mat3(instanceMatrix) * normal));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; varying vec3 vCrown; varying float vDeep;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (length(vViewPosition) < 1.5 + 1.6 * fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.0671, 0.00584))))) discard; // never a leaf across the lens\ndiffuseColor.rgb *= vDeep * 0.82;')
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 eyeW = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz); vec3 totalEmissiveRadiance = diffuseColor.rgb * vec3(0.9, 1.0, 0.45) * (0.03 + 0.2 * pow(max(dot(eyeW, uSun), 0.0), 3.0));');
  };
  m.customProgramCacheKey = () => 'koa-leaf2'; return m;
}

interface Card { m: Matrix4; c: Color; n: Vector3; deep: number }
const TONES = { live: [0x5d6340, 0x4f5839, 0x686440], dry: [0x75684a, 0x665a42, 0x7b7050], thorn: [0x4c513a, 0x5c5840, 0x444a35] } as const;

/** Leaves for every tree, thorn bushes along the banks, and the thickets Ade can hide in. */
export function createLeaves(level: LevelDef) {
  const r = rng(55), group = new Group(), q = new Quaternion(), q2 = new Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), lists: Record<string, Card[]> = { fine: [], fineFar: [], broad: [] };
  const card = (out: Card[], at: Vector3, size: number, lie: number, tone: number, heart: Vector3, deep: number) => { q.setFromAxisAngle(Y, r() * 6.28).multiply(q2.setFromAxisAngle(X, -Math.PI / 2 * lie + (r() - 0.5) * 0.9)); const n = at.clone().sub(heart); n.y = Math.abs(n.y) * 0.4 + n.length() * 0.55; out.push({ m: new Matrix4().compose(at, q, V(size, size, size)), c: new Color(tone).offsetHSL((r() - 0.5) * 0.025, 0, (r() - 0.5) * 0.05), n: n.normalize(), deep }); };
  const dress = (t: TreeAt, out: Card[], n: number, size: number) => {
    const tones = noise2(t.x * 0.3, t.z * 0.3) > 0.68 ? TONES.dry : TONES.live, tone = tones[Math.floor(r() * 3)];
    for (const b of grow(t).bunches) for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()), up = (r() - 0.35) * 2 * b.d * (1.15 - d * d); card(out, V(b.at.x + Math.sin(a) * d * b.r, b.at.y + up, b.at.z + Math.cos(a) * d * b.r), size * b.r * (0.75 + r() * 0.5), t.form === 'baobab' ? 0.3 + r() * 0.5 : 0.55 + r() * 0.45, tone, b.heart, 0.36 + 0.64 * Math.min(1, Math.max(0, up / b.d * 0.5 + 0.5))); }
  };
  for (const s of level.structures) if (s.kind === 'tree') dress(s, s.form === 'baobab' ? lists.broad : lists.fine, s.form === 'baobab' ? 11 : 24, s.form === 'baobab' ? 1.15 : 0.82);
  for (const t of wildTrees()) dress(t, t.form === 'baobab' ? lists.broad : lists.fineFar, t.form === 'baobab' ? 6 : 9, t.form === 'baobab' ? 1.5 : 1.2);
  // Thorn bushes: low, open, and back from the road, so that legs and blades stay in view.
  for (let i = 0, n = 0; i < 6000 && n < 330; i++) {
    const z = 18 - r() * 452, side = r() < 0.6 ? -1 : 1, x = centreX(z) + side * (pathHalfWidth(z) * (0.9 + r() * 0.3) + r() * 7), y = terrainHeight(x, z);
    if (inRavine(z, 3) || y < -1 || flat(x, z) > 1.1 || noise2(x * 0.16, z * 0.16 + 3) < 0.45 || level.structures.some((s) => 'x' in s && s.kind !== 'bound' && Math.hypot(s.x - x, s.z - z) < 3.2)) continue;
    const R = 0.35 + r() * 0.45, tone = (r() < 0.35 ? TONES.dry : TONES.thorn)[Math.floor(r() * 3)], heart = V(x, y, z); n++;
    for (let k = 0; k < 15; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * R, up = R * (0.12 + r() * 0.95 * (1.1 - (d / R) ** 2)); card(lists.fineFar, V(x + Math.sin(a) * d, y + up, z + Math.cos(a) * d), 0.42 + r() * 0.3, 0.15 + r() * 0.5, tone, heart, 0.35 + 0.65 * Math.min(1, up / R)); }
  }
  // Cover: dense thorn, chest high, so it reads at a glance as somewhere to hide.
  for (const c of level.cover ?? []) { const heart = V(c.x, terrainHeight(c.x, c.z), c.z), tone = TONES.thorn[Math.floor(r() * 3)]; for (let k = 0; k < 120; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * c.r * 0.92, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, most = 1.16 - 0.5 * (d / c.r) ** 2, up = 0.1 + Math.sqrt(r()) * most; card(lists.fine, V(x, terrainHeight(x, z) + up, z), 0.42 + r() * 0.34, 0.1 + r() * 0.4, tone, heart, 0.28 + 0.72 * (up / most) ** 1.5); } }
  const mats = { fine: leafMaterial(true), broad: leafMaterial(false) }, plane = new PlaneGeometry(1, 1);
  for (const [name, all] of Object.entries(lists)) {
    const cast = name !== 'fineFar', bins = new Map<number, Card[]>(); for (const c of all) { const k = Math.floor(c.m.elements[14] / 60); bins.get(k)?.push(c) ?? bins.set(k, [c]); }
    for (const list of bins.values()) {
      const geo = plane.clone(), im = new InstancedMesh(geo, name === 'broad' ? mats.broad : mats.fine, list.length), crown = new Float32Array(list.length * 4);
      list.forEach((c, i) => { im.setMatrixAt(i, c.m); im.setColorAt(i, c.c); crown.set([c.n.x, c.n.y, c.n.z, c.deep], i * 4); }); geo.setAttribute('aCrown', new InstancedBufferAttribute(crown, 4)); im.castShadow = cast; im.receiveShadow = cast; im.computeBoundingSphere(); im.name = `leaves-${name}`; group.add(im);
    }
  }
  return { group, update: (t: number) => { sway.value = t; } };
}
