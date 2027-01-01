import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Points, ShaderMaterial } from 'three';

const MAX = 2600;
export interface Burst {
  at: { x: number; y: number; z: number }; n: number; color: number; speed: [number, number]; size: [number, number]; life: [number, number];
  /** 0 = dust, 1 = pure light; below 0 the dust is thicker, for smoke and ash that must hide what is behind it. */
  glow: number; gravity?: number; dir?: { x: number; y: number; z: number }; spread?: number; drag?: number; jitter?: number; intensity?: number; grow?: number;
  /** Sparks are drawn as short lines along their flight. This is their length in widths; 0 draws a round mote. */
  streak?: number;
}

/** One ring buffer of GPU-simulated points. Emitting writes a few attributes; nothing is updated per frame. */
export class Particles {
  readonly points: Points;
  private geo = new BufferGeometry(); private head = 0; private dirty: [number, number] | null = null;
  private pos = new Float32Array(MAX * 3); private vel = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 4); private a = new Float32Array(MAX * 4); private b = new Float32Array(MAX * 3);
  private mat: ShaderMaterial; private time = 0; private c = new Color();
  constructor() {
    this.a.fill(-100);
    for (const [k, arr, n] of [['position', this.pos, 3], ['aVel', this.vel, 3], ['aCol', this.col, 4], ['aLife', this.a, 4], ['aB', this.b, 3]] as const) { const at = new BufferAttribute(arr, n); at.setUsage(DynamicDrawUsage); this.geo.setAttribute(k, at); }
    this.mat = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute vec3 aVel; attribute vec4 aCol, aLife; attribute vec3 aB; uniform float uTime, uPx; varying vec4 vC; varying float vK; varying vec3 vS;
        void main(){ float age=uTime-aLife.x, k=age/max(aLife.y,0.001); vK=k; vC=aCol;
          if(k<0.0||k>=1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=0.0; return; }
          float dr=max(aB.x,0.001), f=(1.0-exp(-dr*age))/dr; vec3 p=position+aVel*f; p.y-=0.5*aLife.w*age*age;
          vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
          float L=1.0; vS=vec3(1.0,0.0,1.0);
          if(aB.z>0.0){ vec3 vel=aVel*exp(-dr*age); vel.y-=aLife.w*age; vec2 d=(modelViewMatrix*vec4(vel,0.0)).xy; float l=length(d); L=1.0+aB.z*min(1.0,l/6.0); vS=vec3(l>1e-3?d/l:vec2(1.0,0.0),L); }
          gl_PointSize=clamp(aLife.z*(aB.z>0.0?L:1.0+aB.y*k)*uPx/max(-mv.z,0.1),0.0,220.0); }`,
      fragmentShader: `varying vec4 vC; varying float vK; varying vec3 vS; void main(){ vec2 d=gl_PointCoord-0.5; if(vS.z>1.01){ d.y=-d.y; d=vec2(dot(d,vS.xy),dot(d,vec2(-vS.y,vS.x))*vS.z); } float r=length(d)*2.0; if(r>1.0) discard;
          float s = vC.a>0.5 ? pow(max(1.0-r,0.0),1.6) : smoothstep(1.0,0.1,r)*0.42; float fade=(1.0-vK)*smoothstep(0.0,0.06,vK+0.03); float a=s*fade;
          gl_FragColor=vec4(vC.rgb*a, a*(1.0-vC.a)); }`,
    });
    this.points = new Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  burst(o: Burst) {
    this.c.set(o.color).multiplyScalar(o.intensity ?? 1);
    const R = Math.random, d = o.dir ?? { x: 0, y: 0, z: 0 }, sp = o.spread ?? 1, j = o.jitter ?? 0;
    for (let n = 0; n < o.n; n++) {
      const i = this.head; this.head = (this.head + 1) % MAX;
      const u = R() * 2 - 1, th = R() * 6.283, q = Math.sqrt(1 - u * u), v = o.speed[0] + R() * (o.speed[1] - o.speed[0]);
      this.pos.set([o.at.x + (R() - 0.5) * j, o.at.y + (R() - 0.5) * j, o.at.z + (R() - 0.5) * j], i * 3);
      this.vel.set([(d.x + q * Math.cos(th) * sp) * v, (d.y + u * sp) * v, (d.z + q * Math.sin(th) * sp) * v], i * 3);
      this.col.set([this.c.r, this.c.g, this.c.b, o.glow], i * 4);
      this.a.set([this.time + R() * 0.02, o.life[0] + R() * (o.life[1] - o.life[0]), o.size[0] + R() * (o.size[1] - o.size[0]), o.gravity ?? 0], i * 4);
      this.b.set([o.drag ?? 2, o.grow ?? 0, o.streak ?? 0], i * 3);
      this.dirty = this.dirty ? [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)] : [i, i];
    }
  }
  update(dt: number, px: number) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time; this.mat.uniforms.uPx.value = px;
    if (!this.dirty) return;
    const [lo, hi] = this.dirty; this.dirty = null;
    for (const at of Object.values(this.geo.attributes) as BufferAttribute[]) { at.addUpdateRange(lo * at.itemSize, (hi - lo + 1) * at.itemSize); at.needsUpdate = true; }
  }
}

/** Ash that never stops falling: a box of flakes that wraps around the camera. */
export function createAshfall(count: number) {
  const g = new BufferGeometry(), p = new Float32Array(count * 3), s = new Float32Array(count);
  for (let i = 0; i < count; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); s[i] = Math.random(); }
  g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aS', new BufferAttribute(s, 1));
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: `attribute float aS; uniform float uTime,uPx; varying float vS,vA; void main(){ vec3 B=vec3(26.0,12.0,26.0); vec3 q=position*B + vec3(uTime*(0.7+aS*0.6), -uTime*(0.35+aS*0.3), uTime*0.3) + vec3(sin(uTime*0.8+aS*40.0),0.0,cos(uTime*0.7+aS*31.0))*0.5;
      vec3 o=cameraPosition-B*0.5; q=mod(q-o,B)+o; vec4 mv=viewMatrix*vec4(q,1.0); vS=aS; float d=-mv.z; vA=smoothstep(0.6,2.0,d)*smoothstep(13.0,8.0,d); gl_Position=projectionMatrix*mv; gl_PointSize=(aS>0.93?0.030:0.022+aS*0.026)*uPx/max(d,0.1); }`,
    fragmentShader: `varying float vS,vA; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.3,r)*vA; if(vS>0.93) gl_FragColor=vec4(vec3(3.2,0.95,0.2)*a,0.0); else gl_FragColor=vec4(vec3(0.36,0.32,0.30)*a*0.6,a*0.6); }`,
  });
  const pts = new Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6;
  return { points: pts, update: (t: number, px: number) => { mat.uniforms.uTime.value = t; mat.uniforms.uPx.value = px; } };
}

export interface Flame { x: number; y: number; z: number; size: number }
/** Upright billboards with a scrolling flame. */
export function createFlames(list: Flame[]) {
  const g = new InstancedBufferGeometry(), base = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const at = new Float32Array(list.length * 4); list.forEach((f, i) => at.set([f.x, f.y, f.z, f.size], i * 4));
  const attr = new InstancedBufferAttribute(at, 4); g.setAttribute('aAt', attr); g.instanceCount = list.length;
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec4 aAt; varying vec2 vUv; varying float vI; void main(){ vUv=uv; vI=aAt.x*3.1+aAt.z; vec3 c=aAt.xyz; vec3 to=normalize(vec3(cameraPosition.x-c.x+1e-4,0.0,cameraPosition.z-c.z)); vec3 r=vec3(to.z,0.0,-to.x); vec3 p=c+r*position.x*aAt.w*1.25+vec3(0.0,position.y*aAt.w*2.0,0.0); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vI; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 u=vec2(vUv.x-0.5,vUv.y); float t=uTime*2.1+vI; float w=n(vec2(u.x*4.0+vI,u.y*2.6-t))*0.65+n(vec2(u.x*9.0,u.y*6.0-t*1.9))*0.35; u.x+=(w-0.5)*0.42*u.y; float body=1.0-smoothstep(0.0,max(0.02,0.36*(1.0-u.y*0.75)),abs(u.x)); float f=body*smoothstep(1.0,0.1,u.y+w*0.55)*smoothstep(0.0,0.06,u.y); f=clamp(f*1.7,0.0,1.0);
        vec3 c=mix(vec3(1.0,0.16,0.02),vec3(1.0,0.62,0.18),smoothstep(0.35,0.95,f)); gl_FragColor=vec4(c*f*f*3.4,1.0); }`,
  });
  const mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, update: (t: number) => { mat.uniforms.uTime.value = t; }, setSize: (i: number, s: number) => { attr.setW(i, s); attr.needsUpdate = true; } };
}

/** Ash wall that closes the Throne Court. */
export function createSeal(width: number, height: number) {
  // Dark smoke standing off the ground with thin threads of crimson in it. Measured in metres, so a wide curtain is not a stretched one.
  const mat = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uA: { value: 0 }, uSize: { value: [width, height] } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime,uA; uniform vec2 uSize; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),g=fract(p); g=g*g*(3.0-2.0*g); return mix(mix(h(i),h(i+vec2(1,0)),g.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),g.x),g.y); }
      float f(vec2 p){ return n(p)*0.5+n(p*2.1+3.7)*0.3+n(p*4.3-1.9)*0.2; }
      void main(){ vec2 q=vUv*uSize; float w=f(vec2(q.x*0.55,q.y*0.35-uTime*0.22)); vec2 k=vec2(q.x*1.1+w*2.2,q.y*0.55-uTime*0.42); float edge=uA*smoothstep(0.0,0.1,vUv.x)*smoothstep(1.0,0.9,vUv.x), fall=pow(clamp(1.0-vUv.y,0.0,1.0),1.35);
        float smoke=smoothstep(0.3,0.75,f(k)+0.22*fall)*fall, vein=pow(clamp(1.0-abs(f(k*1.25+5.0)*2.0-1.0),0.0,1.0),14.0)*fall; vec3 c=vec3(0.055,0.014,0.014)*smoke+vec3(0.72,0.05,0.028)*vein*(0.35+0.65*w); gl_FragColor=vec4(c*edge,(smoke*0.62+vein*0.25)*edge); }` });
  const mesh = new Mesh(new PlaneGeometry(width, height), mat); mesh.visible = false;
  return { mesh, update: (t: number, dt: number, on: boolean) => { const u = mat.uniforms.uA; u.value += ((on ? 1 : 0) - u.value) * Math.min(1, dt * 3); mesh.visible = u.value > 0.01; mat.uniforms.uTime.value = t; } };
}
