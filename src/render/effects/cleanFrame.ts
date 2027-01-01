import { Pass } from 'postprocessing';
import { ShaderMaterial, Uniform, Vector2, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';

/**
 * Is this number broken? Reads the bits instead of calling isnan: graphics drivers that compile with "fast math"
 * (Chrome on a Mac does) are allowed to assume no number is ever broken, and remove isnan altogether.
 */
export const BROKEN = /* glsl */ `
#ifndef KOA_BROKEN
#define KOA_BROKEN
bool koaBroken(vec4 c){ uvec4 b = floatBitsToUint(c) & uvec4(0x7f800000u); return b.x == 0x7f800000u || b.y == 0x7f800000u || b.z == 0x7f800000u || b.w == 0x7f800000u; }
#endif
`;

/** The brightest value the picture may hold before bloom. */
export const BRIGHTEST = 40;

/** A page of story covers the whole view. After a few frames, enough to get the next place ready, nothing behind it is drawn. */
export const still = { on: false, drawn: 0 };

/**
 * Runs once on the finished 3D picture, before bloom. Bloom averages each pixel with everything around it, so one
 * broken pixel turns the whole screen black. Here a broken pixel is filled in from its healthy neighbours instead.
 */
export class CleanFramePass extends Pass {
  private readonly material: ShaderMaterial;
  /** Play-test scripts can look at the raw picture here. */
  probe: ((gl: WebGLRenderer, raw: WebGLRenderTarget) => void) | null = null;
  constructor() {
    super('CleanFramePass');
    this.fullscreenMaterial = this.material = new ShaderMaterial({
      name: 'CleanFrame', depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { inputBuffer: new Uniform<Texture | null>(null), uTexel: new Uniform(new Vector2(1, 1)) },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D inputBuffer; uniform vec2 uTexel; varying vec2 vUv; ${BROKEN}
        void main(){
          vec4 c = texture2D(inputBuffer, vUv);
          if (koaBroken(c)) {
            vec4 sum = vec4(0.0); float n = 0.0;
            for (int r = 1; r <= 4; r++) { for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec4 s = texture2D(inputBuffer, vUv + vec2(cos(a), sin(a)) * uTexel * float(r * r)); if (!koaBroken(s)) { sum += s; n += 1.0; } } if (n > 0.0) break; }
            c = n > 0.0 ? sum / n : vec4(0.1, 0.11, 0.12, 1.0);
          }
          gl_FragColor = vec4(min(max(c.rgb, 0.0), ${BRIGHTEST.toFixed(1)}), 1.0);
        }`,
    });
  }
  override render(renderer: WebGLRenderer, input: WebGLRenderTarget | null, output: WebGLRenderTarget | null) {
    if (!input) return;
    this.probe?.(renderer, input);
    this.material.uniforms.inputBuffer.value = input.texture; this.material.uniforms.uTexel.value.set(1 / input.width, 1 / input.height);
    if (still.on && still.drawn++ > 3) return;
    renderer.setRenderTarget(this.renderToScreen ? null : output); renderer.render(this.scene, this.camera);
  }
}

export const cleanFrame = new CleanFramePass();
