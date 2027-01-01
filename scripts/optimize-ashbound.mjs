// Makes the runtime copies of the official Ashbound assets from the untouched masters:
// node scripts/optimize-ashbound.mjs <folder with ashbound_soldier.glb, ashbound_blade.glb, fallen_sun_shield.glb> [out folder]   (run borrow-clips.mjs on the soldier first, see docs/ASHBOUND.md)
// Geometry, skeleton and clips are kept. Textures become WebP (the hand-held pieces at 1024, which is still 15 pixels a centimetre
// on the shield), dead animation tracks go, and each gets an emission map holding only its painted fractures.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { loadRig } from './rig.mjs';

const [, , from, to = 'public/models/private'] = process.argv;
if (!from) { console.error('usage: node scripts/optimize-ashbound.mjs <masters folder> [out folder]   (run borrow-clips.mjs on the soldier first, see docs/ASHBOUND.md)'); process.exit(1); }
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const py = (...a) => execFileSync('python3', ['-I', ...a], { stdio: ['ignore', 'inherit', 'inherit'] }), mask = fileURLToPath(new URL('./corruption-mask.py', import.meta.url));
mkdirSync(to, { recursive: true });

const LIST = [['ashbound_soldier', 'ashbound-soldier', 2048], ['ashbound_blade', 'ashbound-blade', 1024], ['fallen_sun_shield', 'fallen-sun-shield', 1024], ['corrupted_brute_animated', 'corrupted-brute', 2048], ['ashbreaker_maul', 'ashbreaker-maul', 1024], ['hollow_general_animated', 'hollow-general', 2048], ['crownslayer', 'crownslayer', 1024]];
for (const [file, out, size] of LIST) {
  if (!existsSync(join(from, `${file}.glb`))) { console.log(`${file}: not in the folder, left alone`); continue; }
  const src = join(from, `${file}.glb`), dst = join(to, `${out}.glb`), doc = await io.read(src), root = doc.getRoot(), mat = root.listMaterials()[0], prim = root.listMeshes()[0].listPrimitives()[0], tmp = mkdtempSync(join(tmpdir(), 'ash-'));
  const count = () => ({ clips: root.listAnimations().length, joints: root.listSkins()[0]?.listJoints().length ?? 0, triangles: prim.getIndices().getCount() / 3 }), before = JSON.stringify(count());
  let eyes = '-';
  if (file === 'ashbound_soldier') {
    // The eyes: triangles on the front of the helmet at eye height.
    const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices(), list = [];
    for (let i = 0; i < I.getCount(); i += 3) { const v = [0, 1, 2].map((k) => I.getScalar(i + k)), p = v.map((k) => P.getElement(k, [])), y = (p[0][1] + p[1][1] + p[2][1]) / 3, z = (p[0][2] + p[1][2] + p[2][2]) / 3; if (y > 1.52 && y < 1.68 && z > 0) list.push(v.map((k) => U.getElement(k, []))); }
    eyes = join(tmp, 'eyes.json'); writeFileSync(eyes, JSON.stringify(list));
  }
  writeFileSync(join(tmp, 'base'), mat.getBaseColorTexture().getImage()); py(mask, join(tmp, 'base'), eyes, join(tmp, 'glow.png'), '1024');
  if (process.env.KEEP) writeFileSync(join(process.env.KEEP, `${out}-glow.png`), readFileSync(join(tmp, 'glow.png')));
  mat.setEmissiveTexture(doc.createTexture('fractures').setImage(readFileSync(join(tmp, 'glow.png'))).setMimeType('image/png')).setEmissiveFactor([1, 1, 1]);
  for (const [i, t] of root.listTextures().entries()) {
    const a = join(tmp, `${i}.in`), b = join(tmp, `${i}.webp`); writeFileSync(a, t.getImage());
    py('-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");n=int(sys.argv[4]);im=im.resize((n,n),Image.LANCZOS) if im.width>n else im;im.save(sys.argv[2],"WEBP",quality=int(sys.argv[3]),method=6)', a, b, t === mat.getNormalTexture() ? '93' : '90', String(size));
    t.setImage(readFileSync(b)).setMimeType('image/webp');
  }
  doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  for (const a of root.listAnimations()) for (const c of a.listChannels()) {
    const p = c.getTargetPath(), n = c.getTargetNode(); if (p === 'rotation' || (p === 'translation' && /Hips$/.test(n.getName()))) continue;
    const o = c.getSampler().getOutput(), rest = p === 'scale' ? n.getScale() : n.getTranslation(), v = []; let far = 0;
    for (let i = 0; i < o.getCount(); i++) { o.getElement(i, v); far = Math.max(far, ...v.map((x, k) => Math.abs(x - rest[k]))); }
    if (far < 1e-3) c.dispose(); else console.log('kept', a.getName(), n.getName(), p, far.toFixed(4));
  }
  await doc.transform(resample({ tolerance: 1e-5 }), dedup(), prune({ keepLeaves: true, keepAttributes: true }), ...(root.listSkins().length ? [meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 })] : []));
  await io.write(dst, doc); rmSync(tmp, { recursive: true });
  if (JSON.stringify(count()) !== before) throw new Error(`content changed: ${before} ${JSON.stringify(count())}`);
  let note = '';
  if (root.listSkins().length) {
    const A = await loadRig(src), B = await loadRig(dst); let worst = 0;
    for (const n of Object.keys(A.clips)) for (let i = 0; i <= 40; i++) { const t = (A.clips[n].duration * i) / 40; A.pose(n, t); B.pose(n, t); for (const j of A.joints) worst = Math.max(worst, A.at(j).distanceTo(B.at(j))); }
    if (worst > 0.005) throw new Error(`animation drifted ${worst} m`); note = `, largest joint difference ${(worst * 1000).toFixed(2)} mm`;
  }
  console.log(`${file}: ${(statSync(src).size / 1e6).toFixed(1)} MB -> ${(statSync(dst).size / 1e6).toFixed(1)} MB, ${before}${note}`);
}
