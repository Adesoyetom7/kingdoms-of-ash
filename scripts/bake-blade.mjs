// Records the path of the sword's edge through every attack, so hits can be tested against it without a browser:
// node scripts/bake-blade.mjs. Writes src/config/heroBlade.json and ashboundBlade.json (positions of the edge only, nothing from the models).
import { writeFileSync } from 'node:fs';
import { Matrix4, Object3D, Quaternion, Euler, Vector3 } from 'three';
import { BODIES } from '../src/config/ashbound.ts';
import { ATTACK_CLIPS, HERO } from '../src/config/heroMotion.ts';
import { WEAPONS, edgeOf } from '../src/config/weapons.ts';
import { loadRig, plain } from './rig.mjs';

async function bake(model, clips, w) {
const rig = await loadRig(`public/${model.url}`), k = model.height / model.modelHeight, FPS = 60, out = {};
const z = new Vector3(...w.hand.blade).normalize(), y = new Vector3(...w.hand.flat), x = new Vector3().crossVectors(y, z).normalize(); y.crossVectors(z, x);
const s = new Object3D(); s.position.set(...w.hand.position); s.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).multiply(new Quaternion().setFromEuler(new Euler(...(w.hand.turn ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180)))); s.scale.setScalar(w.hand.scale ?? 1);
rig.get(plain(w.hand.bone)).add(s);
const sigma = 0.12 * FPS, R = Math.round(0.28 * FPS);
for (const [id, c] of Object.entries(clips)) {
  const D = rig.clips[c.clip].duration, N = Math.floor(D * FPS), hips = [];
  for (let i = 0; i <= N; i++) { rig.pose(c.clip, i / FPS); hips.push(rig.at('mixamorigHips')); }
  const root = (i) => { let a = 0, b = 0, n = 0; for (let d = -R; d <= R; d++) { const h = hips[Math.max(0, Math.min(N, i + d))], g = Math.exp(-(d * d) / (2 * sigma * sigma)); a += h.x * g; b += h.z * g; n += g; } return [a / n, b / n]; };
  const ca = Math.cos(c.aim ?? 0), sa = Math.sin(c.aim ?? 0), turned = (x, y, z) => [(x * ca + z * sa) * k, y * k, (z * ca - x * sa) * k];
  const i0 = Math.floor(c.from * FPS), i1 = Math.ceil(c.to * FPS), p = [];
  for (let i = i0; i <= i1; i++) { rig.pose(c.clip, i / FPS); const [rx, rz] = root(i); if (c.limb) { const A = rig.at(c.limb.from), B = rig.at(c.limb.to), L = A.distanceTo(B), E = B.clone().sub(A).multiplyScalar(1 + c.limb.past / L).add(A); for (const v of [A, E]) p.push(...turned(v.x - rx, v.y, v.z - rz).map((n) => Math.round(n * 1000) / 1000)); } else for (const e of edgeOf(w)) { const v = new Vector3(0, 0, e).applyMatrix4(s.matrixWorld); p.push(...turned(v.x - rx, v.y, v.z - rz).map((n) => Math.round(n * 1000) / 1000)); } }
  out[id] = { from: i0 / FPS, fps: FPS, p };
  let far = 0, side = 0; for (let i = Math.floor(c.hit * FPS); i <= c.through * FPS; i++) if (p[(i - i0) * 6 + 5] > far) { far = p[(i - i0) * 6 + 5]; side = p[(i - i0) * 6 + 3]; }
  console.log(id.padEnd(12), c.clip.padEnd(24), `reach ahead ${far.toFixed(2)} m, ${side.toFixed(2)} to the left there`);
}
return out;
}
const save = (file, out) => writeFileSync(new URL(`../src/config/${file}`, import.meta.url), JSON.stringify(out));
save('heroBlade.json', await bake(HERO, ATTACK_CLIPS, WEAPONS.oathkeeper));
const foes = {}; for (const b of Object.values(BODIES)) Object.assign(foes, await bake(b, b.attacks, WEAPONS[b.weapon ?? 'ashboundBlade']));
save('ashboundBlade.json', foes);
