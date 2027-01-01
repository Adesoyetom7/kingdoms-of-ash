// Shared by the tools that make runtime copies of still models.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

export function toWebp(image, size, quality) {
  const tmp = mkdtempSync(join(tmpdir(), 'tex-')), a = join(tmp, 'a'), b = join(tmp, 'b.webp'); writeFileSync(a, image);
  execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");n=int(sys.argv[4]);im=im.resize((n,n),Image.LANCZOS) if im.width>n else im;im.save(sys.argv[2],"WEBP",quality=int(sys.argv[3]),method=6)', a, b, String(quality), String(size)]);
  const out = readFileSync(b); rmSync(tmp, { recursive: true }); return out;
}
/** Fewer triangles, keeping texture seams where it can. Thatch and rubble are made of many loose pieces, so the last try lets small ones go. */
export function lighter(m, ratio) {
  if (ratio === 1) return m; const target = Math.floor((m.idx.length * ratio) / 3) * 3, attrs = new Float32Array((m.pos.length / 3) * 5);
  for (let i = 0; i < m.pos.length / 3; i++) attrs.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5);
  // Never across a seam of the texture: a lighter mesh with smeared carvings is worse than a few more triangles. Tried gently first.
  let idx = m.idx, err = 0;
  for (const [loose, most] of [[1, 0.09], [0.4, 0.09], [0.12, 0.09], [0, 0.09], [0.1, 0.4]]) { [idx, err] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attrs, 5, [0.35, 0.35, 0.35, 0.7, 0.7].map((x) => x * loose), null, target, most, most > 0.1 ? ['Prune', 'Permissive'] : ['Prune']); if (idx.length <= target * 1.15) break; }
  const map = new Map(), P = [], N = [], U = [], I = new Uint32Array(idx.length);
  idx.forEach((v, i) => { let k = map.get(v); if (k === undefined) { map.set(v, (k = map.size)); P.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); N.push(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]); U.push(m.uv[v * 2], m.uv[v * 2 + 1]); } I[i] = k; });
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: I, err };
}

