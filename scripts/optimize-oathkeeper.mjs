// Makes the runtime copy of the official Oathkeeper from the untouched master: node scripts/optimize-oathkeeper.mjs <master.glb> [out.glb]
// Geometry and the three original maps are kept as they are (maps become WebP at the same size). The only addition is an
// emission map holding the golden engravings, so they can light up without the rest of the sword.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , src, out = 'public/models/private/oathkeeper.glb'] = process.argv;
if (!src) { console.error('usage: node scripts/optimize-oathkeeper.mjs <master.glb> [out.glb]'); process.exit(1); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), root = doc.getRoot(), mat = root.listMaterials()[0], prim = root.listMeshes()[0].listPrimitives()[0], tmp = mkdtempSync(join(tmpdir(), 'oath-'));
const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices(), geo = { blade: [], emblem: [] };
for (let i = 0; i < I.getCount(); i += 3) {
  const v = [0, 1, 2].map((k) => I.getScalar(i + k)), p = v.map((k) => P.getElement(k, [])), uv = v.map((k) => U.getElement(k, [])), y = (p[0][1] + p[1][1] + p[2][1]) / 3, x = Math.abs(p[0][0] + p[1][0] + p[2][0]) / 3;
  if (y < 0.13) geo.blade.push(uv); else if (y > 0.14 && y < 0.24 && x < 0.035) geo.emblem.push(uv);
}
writeFileSync(join(tmp, 'geo.json'), JSON.stringify(geo)); writeFileSync(join(tmp, 'base'), mat.getBaseColorTexture().getImage());
const py = (...a) => execFileSync('python3', ['-I', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
py(fileURLToPath(new URL('./emission-mask.py', import.meta.url)), join(tmp, 'base'), join(tmp, 'geo.json'), join(tmp, 'glow.png'));
mat.setEmissiveTexture(doc.createTexture('engravings').setImage(readFileSync(join(tmp, 'glow.png'))).setMimeType('image/png')).setEmissiveFactor([1, 1, 1]);
for (const [i, t] of root.listTextures().entries()) {
  const a = join(tmp, `${i}.in`), b = join(tmp, `${i}.webp`); writeFileSync(a, t.getImage());
  py('-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],"WEBP",quality=int(sys.argv[3]),method=6)', a, b, t === mat.getNormalTexture() ? '95' : '92');
  t.setImage(readFileSync(b)).setMimeType('image/webp');
}
doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
mkdirSync(dirname(out), { recursive: true }); await io.write(out, doc); if (process.env.KEEP) writeFileSync(process.env.KEEP, readFileSync(join(tmp, 'glow.png'))); rmSync(tmp, { recursive: true });
console.log(`${(statSync(src).size / 1e6).toFixed(1)} MB -> ${(statSync(out).size / 1e6).toFixed(1)} MB, ${P.getCount()} vertices and ${I.getCount() / 3} triangles unchanged`);
