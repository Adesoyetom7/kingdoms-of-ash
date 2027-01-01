import { BufferAttribute, BufferGeometry, CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry, LineSegments, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { ATMOSPHERE, moodAt, shower, WEATHER } from '../../config/atmosphere';
import { centreX, pathHalfWidth, RAVINE, terrainHeight } from '../../level/terrain';
import { rng } from '../../sim/math';

/** Shared by every surface that gets wet, and by the sky when it lightens. */
export const WET = { value: WEATHER.wet as number }, FLASH = { value: 0 }, /** Colour laid over the whole sky. */ SKY = { value: new Vector3(1, 1, 1) };
const blend = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** Rain falls in a box that wraps around the camera. Each drop is one short line; the graphics card does all of the moving. */
function createRain(n: number) {
  const p = new Float32Array(n * 6), e = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()], s = Math.random(); p.set([...a, ...a], i * 6); e.set([0, s, 1, s], i * 4); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aE', new BufferAttribute(e, 2));
  const mat = new ShaderMaterial({ ...blend, uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: `attribute vec2 aE; uniform float uTime, uA; varying float vA; void main(){ vec3 B=vec3(22.0,13.0,22.0), v=vec3(1.5,-15.0,0.6)*(0.85+0.3*aE.y); vec3 o=cameraPosition-B*vec3(0.5,0.45,0.5); vec3 q=mod(position*B+v*uTime-o,B)+o; q+=v*0.026*aE.x; vec4 mv=viewMatrix*vec4(q,1.0); float d=-mv.z;
      vA=uA*smoothstep(0.7,2.2,d)*smoothstep(12.0,6.0,d)*step(aE.y,0.25+uA)*(1.0-0.75*aE.x); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'varying float vA; void main(){ float a=vA*0.3; if(a<0.004) discard; gl_FragColor=vec4(vec3(0.62,0.68,0.74)*a,a*0.5); }' });
  const m = new LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 7; return { m, mat };
}
/** Slow banks of fog lying along the road. They thin out as the camera comes near, so they never hide a fight. */
function createMist(n: number) {
  const r = rng(31), at = new Float32Array(n * 4); for (let i = 0; i < n; i++) { let z = 16 - (i / n) * 200; if (z < RAVINE.near + 2 && z > RAVINE.far - 2) z += 30; const x = centreX(z) + (r() - 0.5) * 2 * (pathHalfWidth(z) + 3); at.set([x, terrainHeight(x, z) + 0.25, z, 5 + r() * 6], i * 4); }
  const base = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.instanceCount = n;
  const mat = new ShaderMaterial({ ...blend, uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: `attribute vec4 aAt; uniform float uTime; varying vec2 vUv; varying float vI, vF; void main(){ vUv=uv; vI=aAt.x*1.7+aAt.z; vec3 c=aAt.xyz; c.x+=sin(uTime*0.05+vI)*2.4; c.z+=cos(uTime*0.04+vI*1.3)*1.6; float d=distance(c,cameraPosition); vF=smoothstep(4.5,11.0,d)*smoothstep(62.0,34.0,d);
      vec3 to=normalize(vec3(cameraPosition.x-c.x+1e-4,0.0,cameraPosition.z-c.z)), s=vec3(to.z,0.0,-to.x); vec3 p=c+s*position.x*aAt.w*1.9+vec3(0.0,(position.y+0.42)*aAt.w*0.3,0.0); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vI, vF; uniform float uTime, uA; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 u=vUv*2.0-1.0; float e=smoothstep(1.0,0.1,length(u*vec2(1.0,0.92))); float w=n(vUv*vec2(4.0,2.2)+vec2(uTime*0.06+vI,uTime*0.02))*0.65+n(vUv*vec2(9.0,5.0)-vec2(uTime*0.09,vI))*0.35; float a=e*smoothstep(0.25,0.8,w)*uA*vF; if(a<0.004) discard; gl_FragColor=vec4(vec3(0.33,0.365,0.40)*a,a); }` });
  const m = new Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; return { m, mat };
}

/** Rain, damp stone, lying mist and distant thunder. All of it follows WEATHER and the mood of the place. */
export class Weather {
  readonly group = new Group(); rain = 0; private r = createRain(WEATHER.drops); private m = createMist(ATMOSPHERE.mist.count); private t = 0; private next = 22; private glow = 0;
  /** Called with 0 (far) to 1 (near) when it thunders. */
  onThunder?: (near: number) => void; /** Cutscenes may hold the rain at a level of their own. */ hold: number | null = null;
  constructor() { this.group.add(this.r.m, this.m.m); }
  setDetail(k: number) { this.r.m.geometry.setDrawRange(0, Math.round(WEATHER.drops * k) * 2); }
  update(dt: number, z: number) {
    this.t += dt; const M = moodAt(z), want = this.hold ?? shower(this.t) * M.rain; this.rain += (want - this.rain) * Math.min(1, dt * 0.6);
    this.r.mat.uniforms.uTime.value = this.t; this.r.mat.uniforms.uA.value = this.rain; this.r.m.visible = this.rain > 0.02; this.m.mat.uniforms.uTime.value = this.t; this.m.mat.uniforms.uA.value = ATMOSPHERE.mist.alpha * M.mist;
    WET.value += ((WEATHER.on ? Math.min(1, WEATHER.wet + this.rain * 0.6) : 0) - WET.value) * Math.min(1, dt * (this.rain > 0.2 ? 0.12 : 0.03));
    if (WEATHER.on && (this.next -= dt) < 0) { const [a, b] = WEATHER.thunder; this.next = a + Math.random() * (b - a); this.glow = 1; const near = Math.random(); setTimeout(() => this.onThunder?.(near), 900 + (1 - near) * 2200); }
    this.glow *= Math.exp(-3.2 * dt); FLASH.value = WEATHER.flash * this.glow * (0.65 + 0.35 * Math.sin(this.t * 31));
    return M;
  }
}
