// Makes the runtime copy of the official Ade from the untouched master:
// node scripts/optimize-ade.mjs <master v2.glb> [out.glb] [master v1.glb]
// Version 2 left out three clips of version 1 that the game uses. With the older master given, they are copied over: same skeleton, same rest pose.
// Same mesh, skeleton, clip names and texture sizes. Textures become WebP, constant animation tracks are dropped, geometry is compressed.
// It then replays every clip in both files and stops if any joint moved.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { loadRig } from './rig.mjs';

const [, , src, out = 'public/models/private/ade-exile-v2.glb', older] = process.argv, BORROW = ['Hit_Reaction_1', 'Jumping_Down', 'Sword_Shout'];
if (!src) { console.error('usage: node scripts/optimize-ade.mjs <master.glb> [out.glb]'); process.exit(1); }
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot(), tmp = mkdtempSync(join(tmpdir(), 'ade-'));
const count = () => ({ clips: root.listAnimations().length, textures: root.listTextures().length, joints: root.listSkins()[0].listJoints().length });
const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
if (older) {
  const O = (await io.read(older)).getRoot(), buf = root.listBuffers()[0];
  for (const n of O.listNodes()) { const m = nodes.get(n.getName()); if (!m) throw new Error(`the older body has a joint ${n.getName()} this one lacks`); const far = Math.max(...n.getRotation().map((x, i) => Math.abs(x - m.getRotation()[i])), ...n.getTranslation().map((x, i) => Math.abs(x - m.getTranslation()[i]))); if (far > 1e-4) throw new Error(`rest pose differs at ${n.getName()}: ${far}`); }
  for (const a of O.listAnimations().filter((a) => BORROW.includes(a.getName()) && !root.listAnimations().some((b) => b.getName() === a.getName()))) {
    const b = doc.createAnimation(a.getName()), copy = (x) => doc.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setBuffer(buf);
    for (const c of a.listChannels()) { const s = doc.createAnimationSampler().setInput(copy(c.getSampler().getInput())).setOutput(copy(c.getSampler().getOutput())).setInterpolation(c.getSampler().getInterpolation()); b.addSampler(s).addChannel(doc.createAnimationChannel().setSampler(s).setTargetNode(nodes.get(c.getTargetNode().getName())).setTargetPath(c.getTargetPath())); }
    console.log('borrowed', a.getName());
  }
}
const before = count();

for (const [i, t] of root.listTextures().entries()) {
  const m = root.listMaterials()[0], normal = t === m.getNormalTexture(), a = join(tmp, `${i}.in`), b = join(tmp, `${i}.webp`);
  writeFileSync(a, t.getImage());
  // Pillow is the only image tool this needs. Normal maps are kept at higher quality so the armour relief survives.
  execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],"WEBP",quality=int(sys.argv[3]),method=6)', a, b, normal ? '94' : '91']);
  t.setImage(readFileSync(b)).setMimeType('image/webp');
}
const webp = doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')); webp.setRequired(true);

// The clips carry a translation and scale track for every joint. Only the hips ever move, so the rest is dead weight.
for (const a of root.listAnimations()) for (const c of a.listChannels()) {
  const p = c.getTargetPath(), n = c.getTargetNode(); if (p === 'rotation' || (p === 'translation' && /Hips$/.test(n.getName()))) continue;
  const o = c.getSampler().getOutput(), rest = p === 'scale' ? n.getScale() : n.getTranslation(), v = [];
  let far = 0; for (let i = 0; i < o.getCount(); i++) { o.getElement(i, v); far = Math.max(far, ...v.map((x, k) => Math.abs(x - rest[k]))); }
  if (far < 1e-3) c.dispose(); else console.log('kept', a.getName(), n.getName(), p, far.toFixed(4));
}
await doc.transform(resample({ tolerance: 1e-5 }), dedup(), prune({ keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
mkdirSync(dirname(out), { recursive: true }); await io.write(out, doc); rmSync(tmp, { recursive: true });

const after = count(); if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`content changed: ${JSON.stringify([before, after])}`);
const A = await loadRig(src), B = await loadRig(out); let worst = 0, where = '';
for (const name of Object.keys(A.clips)) {
  if (!B.clips[name]) throw new Error(`lost clip ${name}`);
  for (let i = 0; i <= 40; i++) {
    const t = (A.clips[name].duration * i) / 40; A.pose(name, t); B.pose(name, t);
    for (const j of A.joints) { const d = A.at(j).distanceTo(B.at(j)); if (d > worst) { worst = d; where = `${name} ${j} ${t.toFixed(2)}`; } }
  }
}
console.log(`${(statSync(src).size / 1e6).toFixed(1)} MB -> ${(statSync(out).size / 1e6).toFixed(1)} MB, ${JSON.stringify(after)}, largest joint difference ${(worst * 1000).toFixed(2)} mm (${where})`);
if (worst > 0.005) throw new Error('animation drifted more than 5 mm');
