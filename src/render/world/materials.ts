import { PHONE, fetchAsset } from '../../state/device';
import { WET } from '../effects/weather';
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three';

/** Surface kinds, in the order art/world.py packs them. Every static mesh shares one material and picks a layer per vertex. */
export const KIND = { earth: 0, stone: 1, wood: 2, metal: 3, ash: 4, relief: 5, ground: 6, thatch: 7, grass: 8, cliff: 9, paved: 10, rough: 11 } as const;
export type SurfaceKind = keyof typeof KIND;
const LAYERS = 12;
/** Repeats per metre for each layer. */
const SCALE = [0.35, 0.3, 0.7, 0.8, 0.3, 0.5, 0.3, 0.8, 0.3, 0.15, 0.24, 0.42];

function arrayTexture(data: Uint8Array, size: number, color: boolean) {
  const t = new DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, LAYERS);
  t.format = RGBAFormat; t.type = UnsignedByteType; t.colorSpace = color ? SRGBColorSpace : NoColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = PHONE ? 2 : 8; t.needsUpdate = true;
  return t;
}
/** Plain mid-grey layers: what the world falls back to if the scans cannot be fetched. */
const plain = (color: boolean) => { const d = new Uint8Array(4 * 4 * 4 * LAYERS); for (let i = 0; i < d.length; i += 4) d.set(color ? [154, 154, 154, 255] : [128, 128, 230, 255], i); return arrayTexture(d, 4, color); };
let colorMap: DataArrayTexture | null = null, normalMap: DataArrayTexture | null = null;

async function strip(url: string, color: boolean) {
  const img = await createImageBitmap(await (await fetchAsset(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), N = img.width, out = new Uint8Array(N * N * 4 * LAYERS);
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  for (let l = 0; l < LAYERS; l++) {
    g.drawImage(img, 0, l * N, N, N, 0, 0, N, N);
    const px = g.getImageData(0, 0, N, N).data; // image rows run down, texture rows run up
    for (let y = 0; y < N; y++) out.set(px.subarray(y * N * 4, (y + 1) * N * 4), (l * N + (N - 1 - y)) * N * 4);
  }
  img.close(); return arrayTexture(out, N, color);
}
/** Loads the scanned surfaces. Call once before the stage is built. */
export async function loadSurfaces() {
  if (colorMap) return;
  try { [colorMap, normalMap] = await Promise.all([strip('textures/world-color.webp', true), strip('textures/world-normal.webp', false)]); } catch (e) { console.warn('World surfaces unavailable, using plain colours.', e); }
}

const f = (n: number) => n.toFixed(3);
export function worldMaterial(opts: { ground?: boolean } = {}) {
  colorMap ??= plain(true); normalMap ??= plain(false);
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uCol = { value: colorMap }; s.uniforms.uNor = { value: normalMap }; s.uniforms.uWet = WET;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute ${opts.ground ? 'vec4' : 'vec3'} aSurf; varying ${opts.ground ? 'vec4' : 'vec3'} vSurf; varying vec3 vWp; varying vec3 vWn;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vWp = (modelMatrix * vec4(position,1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
    const common = `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uCol, uNor; varying ${opts.ground ? 'vec4' : 'vec3'} vSurf; varying vec3 vWp, vWn;
        uniform float uWet; float gRough, gDust, gHot, gPool; vec3 gN;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        vec2 un(vec3 t){ return (t.rg - 0.502) * 2.0; }`;
    const solid = `#include <color_fragment>
        vec3 wn = normalize(vWn); float layer = floor(vSurf.z + 0.5);
        float sc = ${SCALE.map((v, i) => (i === LAYERS - 1 ? f(v) : `layer == ${i}.0 ? ${f(v)} : `)).join('')};
        vec3 bw = pow(abs(wn), vec3(6.0)); bw /= max(bw.x + bw.y + bw.z, 1e-4);
        vec3 px = vec3(vWp.zy * sc, layer), py = vec3(vWp.xz * sc, layer), pz = vec3(vWp.xy * sc, layer);
        vec3 col = texture(uCol, px).rgb * bw.x + texture(uCol, py).rgb * bw.y + texture(uCol, pz).rgb * bw.z;
        vec3 tx = texture(uNor, px).rgb, ty = texture(uNor, py).rgb, tz = texture(uNor, pz).rgb;
        gRough = tx.b * bw.x + ty.b * bw.y + tz.b * bw.z;
        float big = n2(vWp.xz * 0.45 + vWp.y * 0.3) * 0.6 + n2(vWp.xz * 1.9 - vWp.y) * 0.4, lum = col.g * 3.1;
        // Dust and ash settle on whatever faces the sky; rain has drawn dark streaks down the walls.
        gDust = smoothstep(0.62, 0.98, wn.y + (big - 0.5) * 0.7 - (lum - 1.0) * 0.12) * (layer == 7.0 ? 0.25 : 0.6);
        float streak = (1.0 - abs(wn.y)) * smoothstep(0.52, 0.8, n2(vec2((vWp.x + vWp.z) * 2.3, vWp.y * 0.22))) * (layer == 3.0 || layer == 7.0 ? 0.0 : 0.38);
        if (layer == 1.0 || layer == 5.0 || layer == 11.0) col = mix(col, vec3(dot(col, vec3(0.3,0.59,0.11))) * vec3(0.98, 1.0, 1.02), layer == 5.0 ? 0.6 : 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3,0.59,0.11))) * vec3(1.0, 1.0, 0.98), layer == 3.0 || vSurf.y > 1.5 ? 0.0 : 0.38);
        diffuseColor.rgb *= col * 3.1 * (0.78 + 0.44 * big) * (1.0 - streak);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.19, 0.175) * (0.5 + 0.5 * lum), gDust); gHot = 0.0; gPool = 0.0; diffuseColor.rgb *= 1.0 - 0.28 * uWet * (vSurf.y > 1.5 ? 0.0 : 1.0);
        vec2 a = un(tx), b = un(ty), c = un(tz);
        gN = normalize(wn + (vec3(0.0, a.y, a.x) * bw.x + vec3(b.x, 0.0, b.y) * bw.y + vec3(c, 0.0) * bw.z) * (1.0 - 0.5 * gDust));`;
    const ground = `#include <color_fragment>
        // Laterite, dry grass, paving and burnt earth meet by height, so grains of one sit in the hollows of the next. Steep faces turn to rock.
        vec3 wn = normalize(vWn); vec2 g = vWp.xz; float big = n2(g * 0.31) * 0.6 + n2(g * 1.7) * 0.4, wide = n2(g * 0.06 + 3.0);
        vec3 c0 = texture(uCol, vec3(g * 0.3, 6.0)).rgb, c1 = texture(uCol, vec3(g * 0.27, 8.0)).rgb, c2 = texture(uCol, vec3(g * 0.24, 10.0)).rgb, c3 = texture(uCol, vec3(g * 0.3, 4.0)).rgb;
        vec3 far = texture(uCol, vec3(g * 0.043, 8.0)).rgb;
        vec4 w = vec4(1.0, vSurf.x * 1.7, vSurf.y * 2.2, vSurf.z * 1.8) * (0.35 + vec4(c0.g, c1.g, c2.g * 1.3, c3.g) * 2.2) * vec4(1.0, 0.6 + 0.8 * big, 1.0, 0.5 + big);
        float top = max(max(w.x, w.y), max(w.z, w.w)); w = max(w - top * 0.72, 0.0); w /= max(w.x + w.y + w.z + w.w, 1e-4);
        vec3 col = c0 * mix(vec3(0.43, 0.36, 0.30), vec3(0.40, 0.37, 0.33), wide) * w.x + c1 * mix(vec3(0.335, 0.305, 0.205), vec3(0.235, 0.245, 0.150), smoothstep(0.35, 0.7, wide)) * w.y + c2 * mix(vec3(0.49, 0.465, 0.43), vec3(0.42, 0.42, 0.41), big) * w.z + c3 * vec3(0.24, 0.23, 0.225) * w.w;
        vec3 n0 = texture(uNor, vec3(g * 0.3, 6.0)).rgb, n1 = texture(uNor, vec3(g * 0.27, 8.0)).rgb, n4 = texture(uNor, vec3(g * 0.24, 10.0)).rgb;
        vec2 nn = un(n0) * w.x * 1.4 + un(n1) * (w.y + w.w) * 1.3 + un(n4) * w.z * 1.2; gRough = n0.b * w.x + n1.b * (w.y + w.w) + n4.b * w.z * 0.85;
        float steep = smoothstep(0.80, 0.62, wn.y + (big - 0.5) * 0.16); vec3 bw = pow(abs(wn), vec3(5.0)); bw /= max(bw.x + bw.y + bw.z, 1e-4);
        vec3 rx = texture(uNor, vec3(vWp.zy * 0.15, 9.0)).rgb, rz = texture(uNor, vec3(vWp.xy * 0.15, 9.0)).rgb, ry = texture(uNor, vec3(g * 0.15, 9.0)).rgb;
        vec3 rc = texture(uCol, vec3(vWp.zy * 0.15, 9.0)).rgb * bw.x + texture(uCol, vec3(g * 0.15, 9.0)).rgb * bw.y + texture(uCol, vec3(vWp.xy * 0.15, 9.0)).rgb * bw.z;
        float strata = 0.72 + 0.5 * n2(vec2(vWp.y * 1.1 + big, 0.5)); rc *= 0.55 + 1.5 * (texture(uCol, vec3(vWp.zy * vec2(0.037, 0.05) + 0.3, 9.0)).g * bw.x + texture(uCol, vec3(vWp.xy * vec2(0.037, 0.05) + 0.3, 9.0)).g * (1.0 - bw.x)); col = mix(col, rc * mix(vec3(0.335, 0.265, 0.215), vec3(0.27, 0.245, 0.225), wide) * strata, steep);
        diffuseColor.rgb *= col * 1.7 * (0.74 + 0.3 * big + 0.35 * wide) * (0.72 + 0.28 * far.g * 3.1);
        // Ash corruption: glowing cracks that follow a warped cell pattern.
        vec2 q = g * 1.15 + 0.35 * vec2(n2(g * 2.1), n2(g * 2.1 + 9.0)), qi = floor(q), qf = fract(q); float d1 = 9.0, d2 = 9.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)); float d = length(o + vec2(h2(qi + o), h2(qi + o + 7.3)) - qf); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
        float crack = smoothstep(0.075, 0.0, d2 - d1), rot = smoothstep(0.05, 0.55, vSurf.w + (big - 0.5) * 0.3 * step(0.01, vSurf.w)); gHot = crack * smoothstep(0.25, 0.8, rot); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.018, 0.018) * (0.5 + c3.g * 2.0), rot * 0.9);
        gDust = 0.0;
        // Damp darkens everything a little; where the ground dips, water stands and holds the sky.
        float dip = n2(g * 0.55 + 31.0) * 0.65 + n2(g * 1.6 + 5.0) * 0.35 - c2.g * 0.5 * w.z; gPool = smoothstep(0.60, 0.70, dip + uWet * 0.10) * uWet * smoothstep(0.97, 0.995, wn.y) * (1.0 - min(1.0, w.y * 1.6)) * (1.0 - rot);
        diffuseColor.rgb *= (1.0 - 0.25 * uWet) * (1.0 - 0.42 * gPool); nn *= 1.0 - 0.94 * gPool; gN = normalize(wn + vec3(nn.x, 0.0, nn.y) * (1.0 - steep) + (vec3(0.0, un(rx).y, un(rx).x) * bw.x + vec3(un(ry).x, 0.0, un(ry).y) * bw.y + vec3(un(rz), 0.0) * bw.z) * 1.3 * steep);`;
    // Phones: the same surfaces read with a fifth of the texture samples. Each face takes its picture from the one side it mostly faces,
    // and rock and cracks are only worked out where there are any. Slopes are measured before the branches, as they must be.
    const solidLite = `#include <color_fragment>
        vec3 wn = normalize(vWn), aw = abs(wn), dX = dFdx(vWp), dY = dFdy(vWp); float layer = floor(vSurf.z + 0.5);
        float sc = ${SCALE.map((v, i) => (i === LAYERS - 1 ? f(v) : `layer == ${i}.0 ? ${f(v)} : `)).join('')};
        bool fx = aw.x > aw.y && aw.x > aw.z, fy = !fx && aw.y > aw.z;
        vec2 uv = (fx ? vWp.zy : fy ? vWp.xz : vWp.xy) * sc, ux = (fx ? dX.zy : fy ? dX.xz : dX.xy) * sc, uy = (fx ? dY.zy : fy ? dY.xz : dY.xy) * sc;
        vec3 col = textureGrad(uCol, vec3(uv, layer), ux, uy).rgb, tn = textureGrad(uNor, vec3(uv, layer), ux, uy).rgb; gRough = tn.b;
        float big = 0.2 + 0.6 * n2(vWp.xz * 0.6 + vWp.y * 0.3), lum = col.g * 3.1;
        gDust = smoothstep(0.62, 0.98, wn.y + (big - 0.5) * 0.7 - (lum - 1.0) * 0.12) * (layer == 7.0 ? 0.25 : 0.6);
        if (layer == 1.0 || layer == 5.0 || layer == 11.0) col = mix(col, vec3(dot(col, vec3(0.3,0.59,0.11))) * vec3(0.98, 1.0, 1.02), layer == 5.0 ? 0.6 : 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3,0.59,0.11))) * vec3(1.0, 1.0, 0.98), layer == 3.0 || vSurf.y > 1.5 ? 0.0 : 0.38);
        diffuseColor.rgb *= col * 3.1 * (0.74 + 0.44 * big);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.19, 0.175) * (0.5 + 0.5 * lum), gDust); gHot = 0.0; gPool = 0.0; diffuseColor.rgb *= 1.0 - 0.28 * uWet * (vSurf.y > 1.5 ? 0.0 : 1.0);
        vec2 a = un(tn); gN = normalize(wn + (fx ? vec3(0.0, a.y, a.x) : fy ? vec3(a.x, 0.0, a.y) : vec3(a, 0.0)) * (1.0 - 0.5 * gDust));`;
    const groundLite = `#include <color_fragment>
        vec3 wn = normalize(vWn), dX = dFdx(vWp) * 0.15, dY = dFdy(vWp) * 0.15; vec2 g = vWp.xz; float big = 0.2 + 0.6 * n2(g * 0.5), wide = n2(g * 0.06 + 3.0);
        vec3 c0 = texture(uCol, vec3(g * 0.3, 6.0)).rgb, c1 = texture(uCol, vec3(g * 0.27, 8.0)).rgb, c2 = texture(uCol, vec3(g * 0.24, 10.0)).rgb, nt = texture(uNor, vec3(g * 0.25, vSurf.y > 0.5 ? 10.0 : 8.0)).rgb;
        vec4 w = vec4(1.0, vSurf.x * 1.7, vSurf.y * 2.2, vSurf.z * 1.8) * (0.35 + vec4(c0.g, c1.g, c2.g * 1.3, c0.g) * 2.2) * vec4(1.0, 0.6 + 0.8 * big, 1.0, 0.5 + big);
        float top = max(max(w.x, w.y), max(w.z, w.w)); w = max(w - top * 0.72, 0.0); w /= max(w.x + w.y + w.z + w.w, 1e-4);
        vec3 col = c0 * mix(vec3(0.43, 0.36, 0.30), vec3(0.40, 0.37, 0.33), wide) * w.x + c1 * mix(vec3(0.335, 0.305, 0.205), vec3(0.235, 0.245, 0.150), smoothstep(0.35, 0.7, wide)) * w.y + c2 * mix(vec3(0.49, 0.465, 0.43), vec3(0.42, 0.42, 0.41), big) * w.z + c0 * vec3(0.24, 0.23, 0.225) * w.w;
        vec2 nn = un(nt) * 1.25; gRough = nt.b; vec3 bump = vec3(nn.x, 0.0, nn.y);
        float steep = smoothstep(0.80, 0.62, wn.y + (big - 0.5) * 0.16);
        if (steep > 0.01) {
          bool fx = abs(wn.x) > abs(wn.z); vec2 uv = (fx ? vWp.zy : vWp.xy) * 0.15, ux = fx ? dX.zy : dX.xy, uy = fx ? dY.zy : dY.xy;
          vec3 rc = textureGrad(uCol, vec3(uv, 9.0), ux, uy).rgb; vec2 rn = un(textureGrad(uNor, vec3(uv, 9.0), ux, uy).rgb);
          rc *= (0.72 + 0.5 * n2(vec2(vWp.y * 1.1 + big, 0.5))) * 1.03; col = mix(col, rc * mix(vec3(0.335, 0.265, 0.215), vec3(0.27, 0.245, 0.225), wide), steep); bump = mix(bump, (fx ? vec3(0.0, rn.y, rn.x) : vec3(rn, 0.0)) * 1.3, steep);
        }
        diffuseColor.rgb *= col * 1.7 * (0.74 + 0.3 * big + 0.35 * wide); gHot = 0.0; gDust = 0.0; float rot = 0.0;
        if (vSurf.w > 0.01) {
          vec2 q = g * 1.15 + 0.35 * vec2(n2(g * 2.1), n2(g * 2.1 + 9.0)), qi = floor(q), qf = fract(q); float d1 = 9.0, d2 = 9.0;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)); float d = length(o + vec2(h2(qi + o), h2(qi + o + 7.3)) - qf); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
          rot = smoothstep(0.05, 0.55, vSurf.w + (big - 0.5) * 0.3); gHot = smoothstep(0.075, 0.0, d2 - d1) * smoothstep(0.25, 0.8, rot); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.018, 0.018) * (0.5 + c0.g * 2.0), rot * 0.9);
        }
        gPool = smoothstep(0.62, 0.72, 0.17 + n2(g * 0.55 + 31.0) * 0.65 - c2.g * 0.5 * w.z + uWet * 0.10) * uWet * smoothstep(0.97, 0.995, wn.y) * (1.0 - min(1.0, w.y * 1.6)) * (1.0 - rot);
        diffuseColor.rgb *= (1.0 - 0.25 * uWet) * (1.0 - 0.42 * gPool); gN = normalize(wn + bump * (1.0 - 0.94 * gPool));`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', common)
      .replace('#include <color_fragment>', PHONE ? (opts.ground ? groundLite : solidLite) : opts.ground ? ground : solid)
      .replace('#include <roughnessmap_fragment>', opts.ground ? 'float roughnessFactor = mix(clamp(0.45 + gRough * 0.6 - 0.2 * uWet, 0.3, 1.0), 0.07, gPool);' : 'float roughnessFactor = clamp(mix(vSurf.x * (0.55 + 0.5 * gRough) * (1.0 - 0.3 * uWet), 1.0 - 0.3 * uWet, gDust), 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', opts.ground ? 'float metalnessFactor = 0.0;' : 'float metalnessFactor = vSurf.y > 1.5 ? 0.0 : vSurf.y * (1.0 - gDust);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', opts.ground ? '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(2.6, 0.075, 0.035) * gHot;' : '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vSurf.y > 1.5 ? vColor.rgb * 3.0 * (0.6 + 0.8 * n2(vWp.xy * 3.0 + vWp.z)) : vec3(0.0));');
  };
  m.customProgramCacheKey = () => `koa-world3-${opts.ground ? 1 : 0}`;
  return m;
}
