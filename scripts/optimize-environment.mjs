// Makes the runtime copies of the official environment assets from the untouched masters:
// node scripts/optimize-environment.mjs <masters folder> [out folder]
// The full mesh is kept as the nearest level of detail. Two lighter levels are reduced from it. "Damage" variants are the official mesh cut
// along a broken line, with the break filled from the asset's own stone texture. Textures become WebP. The masters are only read.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , from, to = 'public/models/private'] = process.argv;
if (!from) { console.error('usage: node scripts/optimize-environment.mjs <masters folder> [out folder]'); process.exit(1); }
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
mkdirSync(to, { recursive: true });

const bump = (x, y) => Math.sin(x * 5.1 + y * 2.3) * 0.5 + Math.sin(x * 11.7 - y * 7.9 + 1.3) * 0.3 + Math.sin(x * 23.1 + y * 19.3) * 0.2;
/**
 * `keep(p)` is a height field: positive is kept. `lift(a, b)` turns a point of the cut plane into a point on the break.
 * `stone` is a texture point in plain weathered stone, and `span` how much texture one metre of break covers.
 */
const FILES = [
  { file: 'ancient_royal_gate', out: 'royal-gate', map: 2048, lods: [1, 0.36], variants: {} },
  { file: 'ruined_wall', out: 'ruined-wall', map: 2048, lods: [1, 0.3], variants: {
    // The left half, torn away right of the middle.
    half: { axis: 0, keep: (p) => 0.55 + 0.42 * bump(p[1], p[2]) - 0.32 * p[1] - p[0] },
  } },
  { file: 'royal_pillar', out: 'royal-pillar', map: 2048, lods: [1, 0.4, 0.12], variants: {
    // Snapped off above the lower carved band, and the part that fell.
    stump: { axis: 1, keep: (p) => 2.35 + 0.34 * p[0] + 0.2 * bump(p[0] * 1.6, p[2] * 1.6) - p[1] },
    top: { axis: 1, keep: (p) => p[1] - (2.35 + 0.34 * p[0] + 0.2 * bump(p[0] * 1.6, p[2] * 1.6)) },
  } },
];

function cut(mesh, { axis, keep }, stone) {
  const { pos, nor, uv, idx } = mesh, P = [], N = [], U = [], I = [], seen = new Map(), edges = new Map(), rim = [];
  const val = new Float32Array(pos.length / 3); for (let i = 0; i < val.length; i++) val[i] = keep([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
  const put = (p, n, u) => { P.push(...p); N.push(...n); U.push(...u); return P.length / 3 - 1; };
  const old = (i) => { let k = seen.get(i); if (k === undefined) seen.set(i, (k = put(pos.subarray(i * 3, i * 3 + 3), nor.subarray(i * 3, i * 3 + 3), uv.subarray(i * 2, i * 2 + 2)))); return k; };
  const mid = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; let k = edges.get(key); if (k === undefined) { const t = val[a] / (val[a] - val[b]), m = (A, s) => Array.from({ length: s }, (_, j) => A[a * s + j] + (A[b * s + j] - A[a * s + j]) * t); edges.set(key, (k = put(m(pos, 3), m(nor, 3), m(uv, 2)))); } return k; };
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]], on = t.map((v) => val[v] > 0), n = on.filter(Boolean).length; if (!n) continue; if (n === 3) { I.push(...t.map(old)); continue; }
    const lone = on.findIndex((v) => v === (n === 1)), a = t[lone], b = t[(lone + 1) % 3], c = t[(lone + 2) % 3], ab = mid(a, b), ac = mid(a, c);
    if (n === 1) { I.push(old(a), ab, ac); rim.push([ab, ac]); } else { I.push(ab, old(b), old(c), ab, old(c), ac); rim.push([ac, ab]); }
  }
  // Fill: every rim edge runs in towards the middle of the break in four rings, following the broken line.
  const o = [0, 1, 2].filter((k) => k !== axis), at = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], mean = [0, 1, 2].map((k) => rim.reduce((s, [a]) => s + P[a * 3 + k], 0) / rim.length);
  const sign = keep([0, 1, 2].map((k) => mean[k] + (k === axis ? 1 : 0))) < keep(mean) ? 1 : -1;
  const onBreak = (p) => { const q = [...p]; for (let i = 0; i < 12; i++) q[axis] += sign * keep(q); return q; };
  const first = P.length / 3;
  for (const [a, b] of rim) {
    const rings = [1, 0.72, 0.4, 0].map((s) => [a, b].map((k) => { const p = at(k), q = p.map((x, j) => (j === axis ? x : mean[j] + (x - mean[j]) * s)); return s === 1 ? p : onBreak(q); }));
    for (let r = 0; r < 3; r++) for (const tri of r < 2 ? [[rings[r][0], rings[r + 1][0], rings[r][1]], [rings[r][1], rings[r + 1][0], rings[r + 1][1]]] : [[rings[r][0], rings[r + 1][0], rings[r][1]]]) {
      const [p, q, s] = tri, e = q.map((x, k) => x - p[k]), f = s.map((x, k) => x - p[k]); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n); if (l < 1e-9) continue;
      const flip = n[axis] * sign < 0; n = n.map((x) => (flip ? -x : x) / l); const ks = (flip ? [p, s, q] : [p, q, s]).map((v) => put(v, n, [stone.u + (v[o[0]] - mean[o[0]]) * stone.span, stone.v + (v[o[1]] - mean[o[1]]) * stone.span])); I.push(...ks);
    }
  }
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: new Uint32Array(I), filled: P.length / 3 - first };
}
function lighter(m, ratio) {
  if (ratio === 1) return m; const target = Math.floor((m.idx.length * ratio) / 3) * 3, attrs = new Float32Array((m.pos.length / 3) * 5);
  for (let i = 0; i < m.pos.length / 3; i++) attrs.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5);
  // Never across a seam of the texture: a lighter mesh with smeared carvings is worse than a few more triangles. Tried gently first.
  let idx = m.idx, err = 0;
  for (const loose of [1, 0.4, 0.12, 0]) { [idx, err] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attrs, 5, [0.35, 0.35, 0.35, 0.7, 0.7].map((x) => x * loose), null, target, 0.09, ['Prune']); if (idx.length <= target * 1.15) break; }
  const map = new Map(), P = [], N = [], U = [], I = new Uint32Array(idx.length);
  idx.forEach((v, i) => { let k = map.get(v); if (k === undefined) { map.set(v, (k = map.size)); P.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); N.push(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]); U.push(m.uv[v * 2], m.uv[v * 2 + 1]); } I[i] = k; });
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: I, err };
}

for (const F of FILES) {
  const src = join(from, `${F.file}.glb`), dst = join(to, `${F.out}.glb`), S = await io.read(src), sr = S.getRoot(), sp = sr.listMeshes()[0].listPrimitives()[0], sm = sr.listMaterials()[0], tmp = mkdtempSync(join(tmpdir(), 'env-'));
  const get = (n) => new Float32Array(sp.getAttribute(n).getArray()), whole = { pos: get('POSITION'), nor: get('NORMAL'), uv: get('TEXCOORD_0'), idx: new Uint32Array(sp.getIndices().getArray()) };
  const D = new Document(), buf = D.createBuffer(), scene = D.createScene(), mat = D.createMaterial(F.out).setDoubleSided(true).setRoughnessFactor(sm.getRoughnessFactor()).setMetallicFactor(sm.getMetallicFactor());
  D.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  // The plainest patch of stone in the picture: middling brightness, little contrast, no strong colour.
  writeFileSync(join(tmp, 'base'), sm.getBaseColorTexture().getImage());
  const spot = JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,json;from PIL import Image,ImageStat;im=Image.open(sys.argv[1]).convert("RGB").resize((512,512));best=None\nfor y in range(0,480,8):\n  for x in range(0,480,8):\n    s=ImageStat.Stat(im.crop((x,y,x+32,y+32)));m=s.mean;l=sum(m)/3;c=max(s.stddev)+abs(l-105)*.35+abs(m[0]-m[2]-45)*.35+max(0,m[1]-m[0]+8)*3\n    if best is None or c<best[0]: best=(c,(x+16)/512,(y+16)/512)\nprint(json.dumps(best))', join(tmp, 'base')], { encoding: 'utf8' })), stone = { u: spot[1], v: spot[2], span: 0.035 };
  for (const [slot, tex, size, q] of [['BaseColorTexture', sm.getBaseColorTexture(), F.map, 88], ['NormalTexture', sm.getNormalTexture(), F.map, 90], ['MetallicRoughnessTexture', sm.getMetallicRoughnessTexture(), F.map / 2, 86]]) {
    const a = join(tmp, slot), b = join(tmp, `${slot}.webp`); writeFileSync(a, tex.getImage());
    execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");n=int(sys.argv[4]);im=im.resize((n,n),Image.LANCZOS) if im.width>n else im;im.save(sys.argv[2],"WEBP",quality=int(sys.argv[3]),method=6)', a, b, String(q), String(size)]);
    mat[`set${slot}`](D.createTexture(slot).setImage(readFileSync(b)).setMimeType('image/webp'));
  }
  const report = [];
  for (const [name, how] of [['whole', null], ...Object.entries(F.variants)]) {
    const m = how ? cut(whole, how, stone) : whole;
    for (const [i, ratio] of F.lods.entries()) {
      const g = lighter(m, ratio), acc = (t, a) => D.createAccessor().setType(t).setArray(a).setBuffer(buf);
      const prim = D.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', g.pos)).setAttribute('NORMAL', acc('VEC3', g.nor)).setAttribute('TEXCOORD_0', acc('VEC2', g.uv)).setIndices(acc('SCALAR', g.idx));
      scene.addChild(D.createNode(`${name}_${i}`).setMesh(D.createMesh(`${name}_${i}`).addPrimitive(prim))); report.push(`${name}${i} ${g.idx.length / 3}`);
    }
  }
  if (whole.idx.length !== sp.getIndices().getCount()) throw new Error('the full mesh lost triangles');
  await D.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 })); await io.write(dst, D); rmSync(tmp, { recursive: true });
  console.log(`${F.file}: ${(statSync(src).size / 1e6).toFixed(1)} MB -> ${(statSync(dst).size / 1e6).toFixed(1)} MB; triangles ${report.join(', ')}`);
}
