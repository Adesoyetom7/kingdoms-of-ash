import { ShaderChunk } from 'three';
import { ATMOSPHERE } from '../config/atmosphere';
import { BROKEN } from './effects/cleanFrame';

const f = (n: number) => n.toFixed(5), v3 = (a: readonly number[]) => `vec3(${a.map(f).join(',')})`;
let done = false;

/**
 * Replaces three's flat fog with height fog that glows toward the sun, for every built-in material, and stops
 * any invalid pixel at the source. A single NaN pixel would otherwise be smeared across the frame by bloom.
 */
export function installShaderChunks() {
  if (done) return; done = true;
  const s = ATMOSPHERE.sunDir, len = Math.hypot(...s), F = ATMOSPHERE.fog;
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogView;\n#endif';
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogView = mvPosition.xyz;\n#endif';
  ShaderChunk.fog_pars_fragment = /* glsl */ `#ifdef USE_FOG
    varying vec3 vFogView; uniform vec3 fogColor; uniform float fogDensity;
    vec3 koaFog(vec3 col, vec3 viewPos){
      float d = length(viewPos);
      vec3 dir = (vec4(viewPos, 0.0) * viewMatrix).xyz / max(d, 1e-4);
      float y0 = cameraPosition.y - ${f(F.base)}, k = ${f(F.heightFalloff)}, dy = dir.y * d;
      float h = exp(-k * max(y0, -20.0)) * (abs(dy) < 0.05 ? 1.0 : (1.0 - exp(-k * clamp(dy, -40.0, 400.0))) / (k * clamp(dy, -40.0, 400.0)));
      float a = 1.0 - exp(-fogDensity * d * clamp(h, 0.0, 3.0));
      float g = max(dot(dir, ${v3(s.map((x) => x / len))}), 0.0);
      vec3 fc = fogColor + ${v3(F.sun)} * (0.32 * g * g + 0.55 * pow(g, 12.0));
      return mix(col, fc, a);
    }
  #endif`;
  ShaderChunk.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = koaFog(gl_FragColor.rgb, vFogView);\n#endif';
  ShaderChunk.common += BROKEN;
  ShaderChunk.opaque_fragment += `
    if (koaBroken(gl_FragColor)) gl_FragColor = vec4(0.1, 0.11, 0.12, 1.0);
    gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 40.0);`;
}
