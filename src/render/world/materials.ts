import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

/** Surface kinds. Every static mesh in the level shares one material and picks its layer per vertex. */
export const KIND = { earth: 0, stone: 1, wood: 2, metal: 3, ash: 4, relief: 5, ground: 6, thatch: 7 } as const;
export type SurfaceKind = keyof typeof KIND;
const N = 384, LAYERS = 8;

const hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise that repeats every `p` cells so textures tile. */
function pn(x: number, y: number, p: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (n: number) => ((n % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (u: number, v: number, f: number, s: number, o = 4) => { let a = 0, m = 0.5, t = 0; for (let i = 0; i < o; i++) { a += pn(u * f, v * f, f, s + i) * m; t += m; m *= 0.5; f *= 2; } return a / t; };
const tri = (x: number) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const HEIGHT: ((u: number, v: number) => number)[] = [
  // Earth plaster: hand-smoothed swells with drying cracks.
  (u, v) => { const c = Math.abs(fbm(u, v, 5, 11, 3) - 0.5); return fbm(u, v, 6, 1) * 0.5 + fbm(u, v, 48, 7, 2) * 0.16 - (1 - step(0, 0.022, c)) * 0.3 + 0.25; },
  // Stone: coursed blocks with worn edges.
  (u, v) => { const row = Math.floor(v * 5), x = u * 3 + (row % 2) * 0.5 + 0.06 * fbm(u, v, 6, 3), y = v * 5 + 0.08 * fbm(u, v, 6, 5); const e = Math.min(1 - tri(x + 0.5), (1 - tri(y + 0.5)) * 0.62); return step(0.0, 0.1, e) * 0.5 + fbm(u, v, 12, 2) * 0.3 + hash(Math.floor(x) % 3, row, 4) * 0.12; },
  (u, v) => 0.5 + 0.3 * (pn(u * 40, v * 3, 40, 8) - 0.5) + 0.3 * (pn(u * 90 % 90, v * 6, 90, 9) - 0.5) - (1 - step(0, 0.06, Math.abs(pn(u * 12, v * 2, 12, 5) - 0.5))) * 0.25,
  (u, v) => 0.5 + (pn(u * 26, v * 26, 26, 3) - 0.5) * 0.35 + (fbm(u, v, 8, 4, 3) - 0.5) * 0.3,
  (u, v) => fbm(u, v, 10, 21, 5) * 0.8 - (1 - step(0, 0.03, Math.abs(fbm(u, v, 7, 31, 2) - 0.5))) * 0.22 + 0.1,
  // Relief: registers of nested diamonds, chevrons and ringed suns, cut into plaster. Original motifs, one per band.
  (u, v) => {
    const band = Math.floor(v * 4), y = (v * 4) % 1, x = (u * 6) % 1, cx = Math.abs(x - 0.5), cy = Math.abs(y - 0.5);
    let g = 0;
    if (band % 4 === 0) g = step(0.42, 0.6, tri((cx + cy) * 3.2));
    else if (band % 4 === 1) g = step(0.4, 0.6, tri(y * 3 + tri(u * 6) * 0.8));
    else if (band % 4 === 2) { const r = Math.hypot(cx, cy); g = r < 0.42 ? step(0.4, 0.6, tri(r * 5)) : 0.9 * step(0.45, 0.55, tri(Math.atan2(y - 0.5, x - 0.5) * 1.9)); }
    else g = step(0.35, 0.6, tri(u * 24)) * step(0.12, 0.2, 0.5 - cy);
    const frame = step(0.42, 0.45, cy);
    return 0.3 + (1 - frame) * g * 0.42 + frame * 0.42 + (fbm(u, v, 14, 6) - 0.5) * 0.28;
  },
  (u, v) => fbm(u, v, 7, 41) * 0.55 + Math.max(0, pn(u * 44, v * 44, 44, 17) - 0.6) * 0.8 + pn(u * 110, v * 110, 110, 19) * 0.13,
  (u, v) => 0.4 + 0.45 * pn(u * 64, v * 5, 64, 71) + 0.2 * (1 - ((v * 5) % 1)),
];
const BUMP = [3.2, 5, 3, 1.4, 4.2, 6.5, 3.6, 4.5];

/** Packs normal.xy, height and roughness for all surfaces into one texture array. Built once while loading. */
function surfaceArray() {
  const data = new Uint8Array(N * N * 4 * LAYERS), h = new Float32Array(N * N);
  for (let l = 0; l < LAYERS; l++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = HEIGHT[l](x / N, y / N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (i: number, j: number) => h[((j + N) % N) * N + ((i + N) % N)];
      const o = (l * N * N + y * N + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * BUMP[l], dy = (at(x, y - 1) - at(x, y + 1)) * BUMP[l], n = Math.hypot(dx, dy, 1), v = at(x, y);
      data[o] = (dx / n) * 127 + 128; data[o + 1] = (dy / n) * 127 + 128; data[o + 2] = Math.min(255, Math.max(0, v * 255)); data[o + 3] = Math.min(255, 255 * (0.72 + 0.28 * (1 - v)));
    }
  }
  const t = new DataArrayTexture(data, N, N, LAYERS);
  t.format = RGBAFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
let tex: DataArrayTexture | null = null;

export function worldMaterial(opts: { ground?: boolean } = {}) {
  tex ??= surfaceArray();
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSurf = { value: tex };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf; varying vec3 vWp; varying vec3 vWn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vWp = (modelMatrix * vec4(position,1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uSurf; varying vec3 vSurf, vWp, vWn;
        float gHeight, gRough, gAsh; vec3 gN;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize(vWn); float layer = floor(vSurf.z + 0.5);
        vec3 bw = pow(abs(wn), vec3(6.0)); bw /= max(bw.x + bw.y + bw.z, 1e-4);
        float sc = layer == 6.0 ? 0.34 : layer == 5.0 ? 0.42 : layer == 3.0 ? 1.1 : layer == 2.0 ? 0.8 : 0.4;
        vec4 tx = texture(uSurf, vec3(vWp.zy * sc, layer)), ty = texture(uSurf, vec3(vWp.xz * sc, layer)), tz = texture(uSurf, vec3(vWp.xy * sc, layer));
        ${opts.ground ? 'vec4 far = texture(uSurf, vec3(vWp.xz * 0.071, 6.0)); ty = mix(ty, far, 0.4);' : ''}
        vec4 tt = tx * bw.x + ty * bw.y + tz * bw.z;
        vec3 nx = vec3(0.0, (tx.g - 0.502) * 2.0, (tx.r - 0.502) * 2.0), ny = vec3((ty.r - 0.502) * 2.0, 0.0, (ty.g - 0.502) * 2.0), nz = vec3((tz.r - 0.502) * 2.0, (tz.g - 0.502) * 2.0, 0.0);
        gHeight = tt.b; gRough = tt.a;
        float big = n2(vWp.xz * 0.45 + vWp.y * 0.3) * 0.6 + n2(vWp.xz * 1.9 - vWp.y) * 0.4;
        // Ash settles on anything that faces the sky, and pools in the low parts of the surface.
        gAsh = smoothstep(0.55, 0.95, wn.y + (big - 0.5) * 0.7 - (gHeight - 0.4) * 0.5) * (layer == 6.0 ? 0.0 : 0.85);
        diffuseColor.rgb *= (0.5 + gHeight * 0.95) * (0.78 + 0.44 * big);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26,0.245,0.235) * (0.7 + 0.5 * gHeight), gAsh);
        gN = normalize(wn + (nx * bw.x + ny * bw.y + nz * bw.z) * (1.0 - 0.6 * gAsh));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vSurf.x * gRough * 1.1, 1.0, gAsh), 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y > 1.5 ? 0.0 : vSurf.y * (1.0 - gAsh);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += step(1.5, vSurf.y) * vColor.rgb * 3.0 * (0.5 + gHeight);');
  };
  m.customProgramCacheKey = () => `koa-world-${opts.ground ? 1 : 0}`;
  return m;
}
