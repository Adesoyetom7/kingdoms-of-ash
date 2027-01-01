import { CircleGeometry, CustomBlending, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Vector3 } from 'three';

const MAX = 48, m = new Matrix4();
/** Under a closed sky the ground is lit from everywhere, so this is only a hint: enough to plant a boot, never a dark patch. The sun's own soft shadow lies there as well. */
export const CONTACT = { body: 0.1, sole: 0.3 } as const;
/** Soft darkening where a body meets the ground. The sun's shadow is lost in shade and dusk; this is what keeps feet planted there. */
export class ContactShadows {
  readonly mesh: InstancedMesh; private n = 0;
  constructor() {
    const g = new CircleGeometry(1, 20).rotateX(-Math.PI / 2); // flat, so the matrix's own height scale is free to carry the darkness
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: 'varying float vD; varying vec2 vP; void main(){ vD=instanceMatrix[1][1]; vP=position.xz; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vD; varying vec2 vP; void main(){ float r=1.0-min(1.0,length(vP)); float a=vD*r*r*(3.0-2.0*r); gl_FragColor=vec4(vec3(0.06,0.063,0.068)*a,a); }',
    }), MAX);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 0;
  }
  begin() { this.n = 0; }
  /** `rise` is the height of the body part above the ground: the shadow widens and fades with it. */
  add(at: { x: number; z: number } | Vector3, ground: number, rx: number, rz: number, yaw: number, dark: number, rise = 0) {
    const k = Math.max(0, 1 - rise / 0.55); if (this.n >= MAX || k <= 0) return; const s = 1 + rise * 1.6, c = Math.cos(yaw), q = Math.sin(yaw);
    m.set(rx * s * c, 0, rz * s * q, at.x, 0, dark * k, 0, ground + 0.025, -rx * s * q, 0, rz * s * c, at.z, 0, 0, 0, 1); this.mesh.setMatrixAt(this.n++, m);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
}
