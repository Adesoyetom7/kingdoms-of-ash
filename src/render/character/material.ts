import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture, type WebGLProgramParametersWithUniforms } from 'three';

export interface CharacterUniforms {
  uCrack: { value: number };
  uGlowColor: { value: Color };
  uFlash: { value: number };
  uDissolve: { value: number };
  uTell: { value: number };
  uTellColor: { value: Color };
}
export const createUniforms = (crack: number): CharacterUniforms => ({
  uCrack: { value: crack }, uGlowColor: { value: new Color(1.0, 0.3, 0.06) }, uFlash: { value: 0 }, uDissolve: { value: 0 }, uTell: { value: 0 }, uTellColor: { value: new Color(1, 0.8, 0.5) },
});

const NOISE = /* glsl */ `
float kHash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float kNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(kHash(i),kHash(i+vec3(1,0,0)),f.x),mix(kHash(i+vec3(0,1,0)),kHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(kHash(i+vec3(0,0,1)),kHash(i+vec3(1,0,1)),f.x),mix(kHash(i+vec3(0,1,1)),kHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

/** Teaches an imported model's own material the same tricks: hit flash, attack tells, ember glow and ash dissolve. */
export function adoptMaterial(src: MeshStandardMaterial, u: CharacterUniforms, glow: { value: number }, /** How much of the soft fill to add. A fully textured model needs little. */ fill = 1) {
  const m = src.clone(); m.envMapIntensity = 1; const lit = !!m.emissiveMap; if (lit) m.emissive.setRGB(1, 1, 1);
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, u, { uGlow: glow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    s.fragmentShader = `#define FILL ${fill.toFixed(3)}\n` + s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind;\nuniform float uFlash,uDissolve,uTell,uGlow; uniform vec3 uTellColor,uGlowColor;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float burn = uDissolve > 0.0 ? kNoise(vBind*13.0)*0.65 + kNoise(vBind*41.0)*0.35 : 1.0;
        if (burn < uDissolve) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1,0.09,0.085), smoothstep(0.35,0.0,burn-uDissolve)*step(0.001,uDissolve));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // The cracks are painted red as well as lit. When the Ash leaves somebody the paint has to cool with the light.
        { float ash = smoothstep(0.1, 0.3, diffuseColor.r - 1.8 * max(diffuseColor.g, diffuseColor.b));
        #ifdef USE_EMISSIVEMAP
          vec3 e = texture2D(emissiveMap, vEmissiveMapUv).rgb; ash = max(ash, smoothstep(0.04, 0.3, max(e.r, max(e.g, e.b))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035,0.032,0.03), ash * (1.0 - smoothstep(0.02, 0.4, uGlow)));
        #endif
        }
        totalEmissiveRadiance *= uGlow;
        // Sky light wrapping round the figure, so dark armour still reads against a bright horizon.
        { float rim = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30,0.27,0.27) * FILL + (0.25 + diffuseColor.rgb) * vec3(0.34,0.24,0.20) * FILL * rim * (0.6 + 0.4 * normal.y); }
        totalEmissiveRadiance += uTellColor * uTell * 0.3 * pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(4.0,2.4,1.4) * uFlash + vec3(0.35,0.2,0.1) * uFlash;
        if (uDissolve > 0.0) totalEmissiveRadiance += uGlowColor * 3.4 * (1.0 - smoothstep(0.0,0.05,burn-uDissolve));`);
  };
  m.customProgramCacheKey = () => `koa-glb-${fill}`;
  return m;
}

/** Shared look for flesh, armour and weapons: painted per-vertex roughness/metal, ember cracks, hit flash, ash dissolve. */
export function characterMaterial(u: CharacterUniforms, cloth?: Texture) {
  const m = new MeshStandardMaterial(cloth ? { map: cloth, side: DoubleSide, roughness: 0.95, alphaTest: 0.45 } : { vertexColors: true });
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, u);
    const painted = !cloth;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind;\n${painted ? 'attribute vec2 aMR; varying vec2 vMR;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBind = ${painted ? 'position' : 'vec3(uv * vec2(0.8, 1.2), 0.0)'};\n${painted ? 'vMR = aMR;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind; ${painted ? 'varying vec2 vMR;' : ''}\nuniform float uCrack,uFlash,uDissolve,uTell; uniform vec3 uGlowColor,uTellColor;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = kNoise(vBind*34.0)*0.6 + kNoise(vBind*90.0)*0.4;
        diffuseColor.rgb *= 0.72 + 0.56*grain;
        float burn = kNoise(vBind*13.0)*0.65 + kNoise(vBind*41.0)*0.35;
        if (uDissolve > 0.0 && burn < uDissolve) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1,0.09,0.085), smoothstep(0.35,0.0,burn-uDissolve)*step(0.001,uDissolve));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 vp = vBind*11.0 + kNoise(vBind*30.0)*0.7;
        float vein = 1.0 - smoothstep(0.0, 0.028, abs(kNoise(vp+3.1)-0.5));
        vein *= smoothstep(0.5,0.72,kNoise(vBind*5.0+7.7)) * (0.35+0.65*grain);
        ${painted ? 'float hot = step(1.5, vMR.y); totalEmissiveRadiance += uGlowColor * hot * (0.9 + 3.2*uCrack + 3.0*uTell); vein *= 1.0 - step(0.3, vMR.y);' : 'vein = 0.0;'}
        totalEmissiveRadiance += uGlowColor * vein * uCrack * 2.2;
        totalEmissiveRadiance += uTellColor * uTell * 0.3 * pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += vec3(1.0,0.72,0.45) * uFlash;
        if (uDissolve > 0.0) totalEmissiveRadiance += vec3(3.4,0.9,0.15) * (1.0 - smoothstep(0.0,0.05,burn-uDissolve));`);
    if (painted) s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMR.x * (0.8 + 0.45*grain), 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.y > 1.5 ? 0.0 : vMR.y;');
  };
  m.customProgramCacheKey = () => (cloth ? 'koa-cloth' : 'koa-char');
  return m;
}

const cache = new Map<string, CanvasTexture>();
/** Woven patterns, drawn rather than sampled: resist-dyed indigo, royal oxblood with bronze thread, and ruin. */
export function clothTexture(pattern: 'adire' | 'tatter' | 'royal') {
  const hit = cache.get(pattern);
  if (hit) return hit;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const [ground, line, accent] = pattern === 'adire' ? ['#1f2a5a', '#8d9cc4', '#c08a3a'] : pattern === 'royal' ? ['#5b1a16', '#c08a3e', '#e0b050'] : ['#3a2f28', '#5a4a3c', '#6e2a1e'];
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  g.strokeStyle = line; g.lineWidth = pattern === 'tatter' ? 2 : 3; g.globalAlpha = pattern === 'tatter' ? 0.35 : 0.7;
  for (let y = 0; y < H; y += 64) {
    const row = (y / 64) % 3;
    for (let x = 0; x < W; x += 64) {
      g.save(); g.translate(x + 32, y + 32);
      if (row === 0) for (const r of [8, 17, 26]) { g.beginPath(); g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); g.stroke(); }
      if (row === 1) for (let i = -28; i <= 28; i += 9) { g.beginPath(); g.moveTo(i, -26); g.lineTo(i + 4, 0); g.lineTo(i, 26); g.stroke(); }
      if (row === 2) { for (const r of [6, 14, 22]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } for (let a = 0; a < 6.28; a += 0.785) { g.beginPath(); g.moveTo(Math.cos(a) * 23, Math.sin(a) * 23); g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); g.stroke(); } }
      g.restore();
    }
    g.fillStyle = line; g.fillRect(0, y - 1, W, 2);
  }
  g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, 0, 7, H); g.fillRect(W - 7, 0, 7, H);
  // Dirt and ash climb from the hem, then the hem itself is torn away.
  const grad = g.createLinearGradient(0, H, 0, H * 0.35); grad.addColorStop(0, 'rgba(120,108,98,.75)'); grad.addColorStop(1, 'rgba(120,108,98,0)');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '160,145,130'},.09)`; g.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
  g.globalCompositeOperation = 'destination-out';
  const deep = pattern === 'tatter' ? 150 : pattern === 'royal' ? 80 : 46;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, H - 6 - Math.random() * deep * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.045))));
  g.lineTo(W, H); g.fill();
  for (let i = 0; i < (pattern === 'tatter' ? 9 : 3); i++) { g.beginPath(); g.ellipse(Math.random() * W, H * (0.4 + Math.random() * 0.5), 4 + Math.random() * 9, 8 + Math.random() * 20, Math.random(), 0, 7); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4;
  cache.set(pattern, t);
  return t;
}
