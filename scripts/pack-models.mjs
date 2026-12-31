// Shrinks every model in public/models: node scripts/pack-models.mjs [file.glb ...]
// Merges duplicate data, quantizes and compresses geometry (EXT_meshopt_compression). Textures are left as exported.
import { readdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

/** Enemies come in groups, so their outfits are thinned. Ade keeps every triangle for close-ups. */
const THIN = { soldier: 0.42, guardian: 0.5 };

await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const dir = 'public/models/', files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => dir + f);
for (const f of files) {
  const before = statSync(f).size, doc = await io.read(f);
  const ratio = THIN[f.replace(/.*\/|\.glb/g, '')];
  if (ratio) for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (!p.listTargets().length) { weldPrimitive(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.004, lockBorder: false }); }
  await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 10, quantizeTexcoord: 13 }));
  await io.write(f, doc); console.log(f, (before / 1e6).toFixed(2), '->', (statSync(f).size / 1e6).toFixed(2), 'MB');
}
