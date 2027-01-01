// Prints where hands, feet and hips are through a clip, in metres from the slow drift of the hips: node scripts/inspect-clip.mjs <clip> [from] [to] [step]
import { loadRig } from './rig.mjs';
const [, , name, from = '0', to, step = '0.05'] = process.argv, rig = await loadRig('public/models/private/ade-exile-v2.glb'), c = rig.clips[name];
const f = (v) => v.toFixed(2).padStart(6);
console.log(name, c.duration.toFixed(2), ' t   | R hand x y z | L hand x y z | R foot | L foot | chest yaw, draw yaw (right hand to left hand), pitch');
let pr, pl;
for (let t = +from; t <= +(to ?? c.duration) + 1e-6; t += +step) {
  rig.pose(name, t); const h = rig.at('mixamorigHips'), rel = (n) => { const p = rig.at(n); return [p.x - h.x, p.y, p.z - h.z]; }, r = rel('mixamorigRightHand'), l = rel('mixamorigLeftHand'), a = rel('mixamorigRightToeBase'), b = rel('mixamorigLeftToeBase');
  const s1 = rig.at('mixamorigLeftArm'), s2 = rig.at('mixamorigRightArm'), chest = Math.atan2(-(s1.z - s2.z), s1.x - s2.x), draw = Math.atan2(l[0] - r[0], l[2] - r[2]), sp = (p, q) => (q ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / +step : 0);
  console.log(t.toFixed(2), '|', r.map(f).join(''), f(sp(r, pr)), '|', l.map(f).join(''), f(sp(l, pl)), '|', a.map(f).join(''), '|', b.map(f).join(''), '|', f(chest), f(draw), f(Math.atan2(l[1] - r[1], Math.hypot(l[0] - r[0], l[2] - r[2]))), 'hips', f(h.x), f(h.y), f(h.z)); pr = r; pl = l;
}
