// Makes the runtime copies of the official bow, arrow and quiver from the untouched masters: node scripts/optimize-weapons.mjs <masters folder> [out folder]
// Each comes out in the frame the game holds it in, so nothing has to be turned by eye later:
//   bow     grip at the origin, +Y along the string, +Z the way the arrow flies. The modelled string is taken off, because it has to bend: the game
//           draws it between the two nocks, whose places are kept as empty nodes.
//   arrow   nock at the origin, +Z to the point.
//   quiver  mouth at +Y, worn face +Z. The arrows are one fused bundle with the body, so they are cut off at the rim into the three clumps the
//           geometry allows. The game hides clumps as the arrows run out.
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { lighter, toWebp } from './static-mesh.mjs';

const [, , from, to = 'public/models/private'] = process.argv;
if (!from) { console.error('usage: node scripts/optimize-weapons.mjs <masters folder> [out folder]'); process.exit(1); }
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; mkdirSync(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

/** Keeps the triangles whose three corners pass. */
function pick(m, keep) {
  const map = new Map(), P = [], N = [], U = [], I = [], at = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (!keep(t.map(at))) continue; for (const v of t) { let k = map.get(v); if (k === undefined) { map.set(v, (k = map.size)); P.push(...at(v)); N.push(...m.nor.subarray(v * 3, v * 3 + 3)); U.push(...m.uv.subarray(v * 2, v * 2 + 2)); } I.push(k); } }
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: new Uint32Array(I) };
}
/** Groups of triangles that touch, biggest first. */
function clumps(m) {
  const par = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(m.pos[i * 3 + k] * 2e4)).join(), find = (a) => { while (par.get(a) !== a) a = par.get(a); return a; };
  for (const i of m.idx) par.set(key(i), key(i)); for (let i = 0; i < m.idx.length; i += 3) { par.set(find(key(m.idx[i + 1])), find(key(m.idx[i]))); par.set(find(key(m.idx[i + 2])), find(key(m.idx[i]))); }
  const names = new Map(); for (const i of m.idx) { const r = find(key(i)); names.set(r, (names.get(r) ?? 0) + 1); }
  const k = (p) => p.map((x) => Math.round(x * 2e4)).join(); return [...names.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => pick(m, (t) => find(k(t[0])) === r));
}
const move = (m, f) => { const v = (a, d) => { for (let i = 0; i < a.length; i += 3) a.set(f([a[i], a[i + 1], a[i + 2]], d), i); return a; }; return { ...m, pos: v(m.pos.slice(), 1), nor: v(m.nor.slice(), 0) }; };

async function make(file, out, size, build) {
  const src = join(from, `${file}.glb`), dst = join(to, `${out}.glb`), S = (await io.read(src)).getRoot(), sp = S.listMeshes()[0].listPrimitives()[0], sm = S.listMaterials()[0], get = (n) => new Float32Array(sp.getAttribute(n).getArray());
  const D = new Document(), buf = D.createBuffer(), scene = D.createScene(), mat = D.createMaterial(out).setDoubleSided(true).setRoughnessFactor(sm.getRoughnessFactor()).setMetallicFactor(sm.getMetallicFactor());
  D.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  for (const [slot, tex, n, q] of [['BaseColorTexture', sm.getBaseColorTexture(), size, 90], ['NormalTexture', sm.getNormalTexture(), size, 90], ['MetallicRoughnessTexture', sm.getMetallicRoughnessTexture(), size / 2, 86]]) mat[`set${slot}`](D.createTexture(slot).setImage(toWebp(tex.getImage(), n, q)).setMimeType('image/webp'));
  const report = [], { parts, marks = {} } = build({ pos: get('POSITION'), nor: get('NORMAL'), uv: get('TEXCOORD_0'), idx: new Uint32Array(sp.getIndices().getArray()) }), acc = (t, a) => D.createAccessor().setType(t).setArray(a).setBuffer(buf);
  for (const [name, g] of Object.entries(parts)) { scene.addChild(D.createNode(name).setMesh(D.createMesh(name).addPrimitive(D.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', g.pos)).setAttribute('NORMAL', acc('VEC3', g.nor)).setAttribute('TEXCOORD_0', acc('VEC2', g.uv)).setIndices(acc('SCALAR', g.idx))))); report.push(`${name} ${g.idx.length / 3}`); }
  for (const [name, p] of Object.entries(marks)) { scene.addChild(D.createNode(name).setTranslation(p)); report.push(`${name} at ${p.map((x) => x.toFixed(3))}`); }
  await D.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 })); await io.write(dst, D);
  console.log(`${file}: ${sp.getIndices().getCount() / 3} triangles, ${(statSync(src).size / 1e6).toFixed(1)} MB -> ${(statSync(dst).size / 1e6).toFixed(2)} MB; ${report.join(', ')}`);
}

await make('hunters_bow', 'hunters-bow', 1024, (m) => {
  // The string runs straight between the nocks, a little off upright in the master.
  const a = [0.0375, 0.115, 0], b = [0.13, 1.125, 0], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], off = (p) => Math.hypot((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0], p[2]);
  const wood = pick(m, (t) => !(t.every((p) => off(p) < 0.0085 && p[1] > 0.1 && p[1] < 1.14)));
  // The grip is the middle of the riser: the wood level with the middle of the string.
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let sum = 0, n = 0;
  const local = (p) => { const x = p[0] - mid[0], y = p[1] - mid[1]; return [p[2], x * u[0] + y * u[1], -(x * u[1] - y * u[0])]; }; // +Z is away from the string
  for (let i = 0; i < wood.pos.length; i += 3) { const p = local([wood.pos[i], wood.pos[i + 1], wood.pos[i + 2]]); if (Math.abs(p[1]) < 0.05) { sum += p[2]; n++; } } const grip = sum / n;
  return { parts: { bow: move(wood, (p, point) => { if (point) { const q = local(p); return [q[0], q[1], q[2] - grip]; } return [p[2], p[0] * u[0] + p[1] * u[1], -(p[0] * u[1] - p[1] * u[0])]; }) }, marks: { nockLow: [0, -len / 2, -grip], nockHigh: [0, len / 2, -grip] } };
});
await make('hunters_arrow', 'hunters-arrow', 1024, (m) => ({ parts: { arrow: move(m, (p, point) => [p[0], -p[2], p[1] + (point ? 0.375 : 0)]), far: move(lighter(m, 0.25), (p, point) => [p[0], -p[2], p[1] + (point ? 0.375 : 0)]) } }));
await make('leather_quiver', 'leather-quiver', 1024, (m) => {
  const rim = 0.165, body = pick(m, (t) => t.some((p) => p[1] <= rim)), bundle = clumps(pick(m, (t) => t.every((p) => p[1] > rim))).slice(0, 3);
  return { parts: { quiver: lighter(body, 0.3), arrows0: lighter(bundle[2], 0.6), arrows1: lighter(bundle[1], 0.32), arrows2: lighter(bundle[0], 0.32) } };
});
