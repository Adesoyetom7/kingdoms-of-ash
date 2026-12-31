// A tiny Node-side player for a skinned GLB, for tools that need joint positions without a browser.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Bone, Quaternion, Vector3 } from 'three';

export const plain = (s) => s.replace(/[^\w-]/g, ''); // three.js drops the colon from "mixamorig:Hips"
export async function loadRig(file) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file), r = doc.getRoot(), map = new Map(), joints = [];
  const make = (n) => { const o = new Bone(); o.name = plain(n.getName()); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); map.set(n, o); if (!n.getMesh()) joints.push(o.name); n.listChildren().forEach((c) => o.add(make(c))); return o; };
  const root = make(r.listScenes()[0].listChildren()[0]), rest = [...map.values()].map((o) => [o, o.position.clone(), o.quaternion.clone()]), clips = {};
  for (const a of r.listAnimations()) {
    let duration = 0;
    const tracks = a.listChannels().map((c) => { const s = c.getSampler(), n = s.getOutput().getElementSize(), k = s.getInput().getCount(), t = [], v = []; for (let i = 0; i < k; i++) { t.push(s.getInput().getElement(i, [])[0]); v.push(s.getOutput().getElement(i, [])); } duration = Math.max(duration, t[k - 1]); return { o: map.get(c.getTargetNode()), p: c.getTargetPath(), t, v, n }; });
    clips[a.getName()] = { duration, tracks };
  }
  const a = new Quaternion(), b = new Quaternion();
  return {
    root, clips, joints, get: (n) => root.getObjectByName(n), at: (n) => root.getObjectByName(n).getWorldPosition(new Vector3()),
    pose(name, time) {
      for (const [o, p, q] of rest) { o.position.copy(p); o.quaternion.copy(q); }
      for (const k of clips[name].tracks) {
        if (k.p === 'scale') continue; let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= time) i++;
        const j = Math.min(k.t.length - 1, i + 1), w = j > i ? Math.min(1, Math.max(0, (time - k.t[i]) / (k.t[j] - k.t[i]))) : 0;
        if (k.p === 'rotation') k.o.quaternion.slerpQuaternions(a.fromArray(k.v[i]), b.fromArray(k.v[j]), w); else k.o.position.fromArray(k.v[i].map((x, d) => x + (k.v[j][d] - x) * w));
      }
      root.updateMatrixWorld(true);
    },
  };
}
