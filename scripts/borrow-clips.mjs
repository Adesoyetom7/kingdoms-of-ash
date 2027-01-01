// Gives one official character some of another's clips: node scripts/borrow-clips.mjs <from.glb> <to.glb> <out.glb> Clip[=NewName] ...
// Both share the Mixamo skeleton but not the exact rest pose, so each joint's constant difference is measured on the clips both files
// already have, and taken out. Travel is scaled by hip height. Nothing that was in the file is changed.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Quaternion, Vector3 } from 'three';
import { loadRig, plain } from './rig.mjs';

const [, , from, to, out, ...names] = process.argv, FPS = 30;
const A = await loadRig(from), B = await loadRig(to), doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(to), root = doc.getRoot(), buffer = root.listBuffers()[0];
const joints = B.joints.filter((n) => n.startsWith('mixamorig') && A.get(n)), shared = Object.keys(A.clips).filter((n) => B.clips[n] && Math.abs(A.clips[n].duration - B.clips[n].duration) < 0.02);
if (!shared.length) throw new Error('no clip in common to measure by');
const world = (R, n) => R.get(n).getWorldQuaternion(new Quaternion());
// Mean of inverse(source) * target over the shared clips, in world space.
const off = Object.fromEntries(joints.map((n) => [n, { sum: [0, 0, 0, 0], first: null }])); let hipA = 0, hipB = 0, far = 0;
const each = (f) => { for (const c of shared) for (let i = 0; i <= 24; i++) { const t = (A.clips[c].duration * i) / 24; A.pose(c, t); B.pose(c, t); f(); } };
each(() => { hipA += A.at('mixamorigHips').y; hipB += B.at('mixamorigHips').y; for (const n of joints) { const d = world(A, n).invert().multiply(world(B, n)), o = off[n]; o.first ??= d.clone(); const s = o.first.dot(d) < 0 ? -1 : 1; [d.x, d.y, d.z, d.w].forEach((v, k) => { o.sum[k] += v * s; }); } });
for (const n of joints) off[n].q = new Quaternion(...off[n].sum).normalize();
const k = hipB / hipA, err = {}; each(() => { for (const n of joints) { const e = world(A, n).multiply(off[n].q).angleTo(world(B, n)); err[n] = Math.max(err[n] ?? 0, e); far = Math.max(far, e); } });
const worst = Object.entries(err).filter(([n]) => !/Hand./.test(n)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, e]) => `${n.slice(9)} ${((e * 180) / Math.PI).toFixed(1)}`);
console.log(`measured on ${shared.length} shared clips (${shared.join(', ')}); hips ${k.toFixed(3)}; worst joints in degrees: ${worst.join(', ')}`);
const node = new Map(root.listNodes().map((n) => [plain(n.getName()), n])), parentQ = new Quaternion(), hipNode = B.get('mixamorigHips');
for (const spec of names) {
  const [name, as = name] = spec.split('='); if (!A.clips[name]) throw new Error(`no clip ${name}`);
  const N = Math.round(A.clips[name].duration * FPS) + 1, time = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from({ length: N }, (_, i) => i / FPS)).setBuffer(buffer), q = Object.fromEntries(joints.map((n) => [n, new Float32Array(N * 4)])), hip = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    A.pose(name, i / FPS); B.pose(shared[0], 0); // any pose: every joint that matters is written below, parents first
    const h = A.at('mixamorigHips').multiplyScalar(k); hipNode.parent ? hipNode.parent.worldToLocal(h) : 0; hipNode.position.copy(h); h.toArray(hip, i * 3);
    for (const n of joints) { const o = B.get(n), w = world(A, n).multiply(off[n].q); o.parent.updateWorldMatrix(true, false); o.parent.getWorldQuaternion(parentQ).invert(); o.quaternion.copy(parentQ.multiply(w)); o.updateMatrixWorld(true); const a = q[n]; if (i && a[i * 4 - 4] * o.quaternion.x + a[i * 4 - 3] * o.quaternion.y + a[i * 4 - 2] * o.quaternion.z + a[i * 4 - 1] * o.quaternion.w < 0) o.quaternion.set(-o.quaternion.x, -o.quaternion.y, -o.quaternion.z, -o.quaternion.w); o.quaternion.toArray(a, i * 4); }
  }
  const anim = doc.createAnimation(as), add = (n, path, type, arr) => { const s = doc.createAnimationSampler().setInput(time).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node.get(n)).setTargetPath(path).setSampler(s)); };
  for (const n of joints) add(n, 'rotation', 'VEC4', q[n]); add('mixamorigHips', 'translation', 'VEC3', hip);
}
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(out, doc); console.log(`wrote ${out}: ${root.listAnimations().length} clips`);
