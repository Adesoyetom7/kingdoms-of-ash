import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, AdditiveBlending } from 'three';
import type { AttackDef } from '../../config/attacks';
import { waveFront } from '../../sim/combat';

const KEEP = 16, SUB = 4, SEG = (KEEP - 1) * SUB;
const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Ribbon swept by a blade, smoothed between frames so fast arcs stay round. */
export class SlashTrail {
  readonly mesh: Mesh;
  private pts: { b: Vector3; t: Vector3; age: number; on: boolean }[] = Array.from({ length: KEEP }, () => ({ b: new Vector3(), t: new Vector3(), age: 9, on: false }));
  private geo = new BufferGeometry(); private pos = new Float32Array((SEG + 1) * 6); private al = new Float32Array((SEG + 1) * 2);
  readonly color = new Color(1, 0.85, 0.65); fade = 0.17;
  constructor() {
    const idx: number[] = [], side = new Float32Array((SEG + 1) * 2);
    for (let i = 0; i <= SEG; i++) { side[i * 2 + 1] = 1; if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    const p = new BufferAttribute(this.pos, 3), a = new BufferAttribute(this.al, 1); p.setUsage(DynamicDrawUsage); a.setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', p); this.geo.setAttribute('aA', a); this.geo.setAttribute('aS', new BufferAttribute(side, 1)); this.geo.setIndex(idx);
    this.mesh = new Mesh(this.geo, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uC: { value: this.color } },
      vertexShader: 'attribute float aA,aS; varying float vA,vS; void main(){ vA=aA; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vA,vS; uniform vec3 uC; void main(){ float e=pow(smoothstep(0.1,1.0,vS),1.8)*smoothstep(1.0,0.93,vS); float a=vA*vA*e; gl_FragColor=vec4(uC*a*(0.35+1.1*smoothstep(0.8,1.0,vS)), a*0.12); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  update(dt: number, base: Vector3, tip: Vector3, on: boolean) {
    for (const p of this.pts) p.age += dt;
    if (dt > 0) { const last = this.pts.pop()!; last.b.copy(base).lerp(tip, 0.25); last.t.copy(tip); last.age = 0; last.on = on; this.pts.unshift(last); }
    else { const p = this.pts[0]; p.b.copy(base).lerp(tip, 0.25); p.t.copy(tip); p.age = 0; } // held on contact: the streak still reaches the steel
    let any = false;
    for (let i = 0; i <= SEG; i++) {
      const s = Math.min(KEEP - 2, Math.floor(i / SUB)), t = i / SUB - s, P = this.pts, a = P[Math.max(0, s - 1)], b = P[s], c = P[s + 1], d = P[Math.min(KEEP - 1, s + 2)];
      const o = i * 6;
      for (const [k, off] of [['b', 0], ['t', 3]] as const) {
        this.pos[o + off] = spline(a[k].x, b[k].x, c[k].x, d[k].x, t); this.pos[o + off + 1] = spline(a[k].y, b[k].y, c[k].y, d[k].y, t); this.pos[o + off + 2] = spline(a[k].z, b[k].z, c[k].z, d[k].z, t);
      }
      const v = b.on && c.on ? Math.max(0, 1 - (b.age + (c.age - b.age) * t) / this.fade) : 0;
      this.al[i * 2] = this.al[i * 2 + 1] = v; if (v > 0.01) any = true;
    }
    this.mesh.visible = any;
    if (any) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aA.needsUpdate = true; }
  }
}

/** Ancestral Wrath: a crescent of gold that leaves the blade and crosses the ground ahead. It is where the rules say it is, and then thins out. */
export class WrathWave {
  readonly mesh: Mesh; private t = 9; private atk: AttackDef | null = null; private m: ShaderMaterial;
  constructor(half: number) {
    // Two sheets on one arc: one lying flat behind the edge, one standing on it, so it reads from any height of the camera.
    const N = 56, p: number[] = [], idx: number[] = [];
    for (const sheet of [0, 1]) for (let i = 0; i <= N; i++) for (const w of [0, 1]) { p.push((i / N) * 2 - 1, w, sheet); if (i < N && !w) { const o = p.length / 3 - 1; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
    this.m = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uR: { value: 1 }, uK: { value: 0 }, uT: { value: 0 }, uH: { value: half } },
      vertexShader: 'uniform float uR,uH; varying vec3 vP; void main(){ vP=position; float u=position.x,w=position.y,taper=1.0-u*u; float a=u*uH, r=uR-(position.z<0.5?(1.0-w)*(0.5+uR*0.22)*taper:0.0); float y=u*0.55+taper*0.5-0.35+(position.z<0.5?-(1.0-w)*0.9*taper:(w-0.42)*1.7*taper); gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*r,y,cos(a)*r,1.0); }',
      fragmentShader: 'uniform float uK,uT; varying vec3 vP; float h(float n){ return fract(sin(n*91.7)*4375.5); } float ns(float x){ float i=floor(x); return mix(h(i),h(i+1.0),smoothstep(0.0,1.0,fract(x))); } void main(){ float w=vP.y,tip=pow(1.0-vP.x*vP.x,0.8); float streak=0.45+0.75*ns(vP.x*26.0+w*2.0-uT*5.0)*ns(vP.x*61.0+uT*3.0+4.0); float e; if(vP.z<0.5) e=pow(w,1.5)*0.62; else { float c=w-0.42; e=(exp(-abs(c)*(c>0.0?5.5:9.0))*0.55+exp(-abs(c)*17.0)*0.8)*(1.0-smoothstep(0.7,1.0,w))*smoothstep(0.0,0.12,w); } float a=e*tip*streak*(1.0-uK); vec3 col=mix(vec3(1.0,0.42,0.08),vec3(1.7,1.15,0.5),smoothstep(0.25,0.95,e*tip)); gl_FragColor=vec4(col*a*1.5,a*0.25); }',
    });
    this.mesh = new Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  cast(atk: AttackDef, at: { x: number; y: number; z: number }, yaw: number) { this.atk = atk; this.t = 0; this.mesh.position.set(at.x, at.y + 1.05, at.z); this.mesh.rotation.y = yaw; }
  /** Returns how far it has come while it is still travelling, for the dust and sparks under it. */
  update(dt: number): number | null {
    const A = this.atk; if (!A) return null; this.t += dt; const over = this.t - A.active, U = this.m.uniforms, fade = Math.max(0, over / 0.34);
    if (fade >= 1) { this.atk = null; this.mesh.visible = false; return null; }
    this.mesh.visible = true; U.uR.value = waveFront(A, this.t) + Math.max(0, over) * 3; U.uK.value = fade; U.uT.value = this.t; return over < 0 ? U.uR.value : null;
  }
}

/** Four-point glint and ground shock ring, pooled. */
export class Flares {
  readonly meshes: Mesh[] = [];
  private live: { m: Mesh; t: number; dur: number; size: number; ring: boolean }[] = [];
  private make(ring: boolean) {
    const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: ring, blending: AdditiveBlending, side: DoubleSide, uniforms: { uC: { value: new Color() }, uK: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv-0.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: ring
        ? 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main(){ float r=length(vUv)*2.0; float w=min(0.28,max(uK,0.0)*0.55); float e=smoothstep(uK-w-1e-3,uK,r)*smoothstep(uK+0.03,uK,r); gl_FragColor=vec4(uC*e*e*(1.0-uK)*smoothstep(0.0,0.2,uK)*0.6,1.0); }'
        : 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main(){ vec2 a=abs(vUv)*2.0; float s=0.012/(a.x*a.y*14.0+0.012)*max(0.0,1.0-length(a)); float core=pow(max(0.0,1.0-length(a)*2.4),3.0); gl_FragColor=vec4(uC*(s+core*0.7)*sin(uK*3.1416)*3.0,1.0); }',
    }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 8; this.meshes.push(m); return m;
  }
  private pool = { glint: [0, 1, 2, 3].map(() => this.make(false)), ring: [0, 1, 2].map(() => this.make(true)) };
  spawn(kind: 'glint' | 'ring', at: { x: number; y: number; z: number }, size: number, dur: number, color: [number, number, number]) {
    const m = this.pool[kind].shift()!; this.pool[kind].push(m); this.live = this.live.filter((l) => l.m !== m);
    m.position.set(at.x, at.y + (kind === 'ring' ? 0.12 : 0), at.z); m.visible = true;
    (m.material as ShaderMaterial).uniforms.uC.value.setRGB(...color);
    m.scale.setScalar(size); if (kind === 'ring') m.rotation.set(-Math.PI / 2, 0, 0);
    this.live.push({ m, t: 0, dur, size, ring: kind === 'ring' });
    return m;
  }
  update(dt: number, cam: { quaternion: Mesh['quaternion'] }) {
    this.live = this.live.filter((l) => {
      l.t += dt; const k = l.t / l.dur; (l.m.material as ShaderMaterial).uniforms.uK.value = Math.min(1, k);
      if (!l.ring) { l.m.quaternion.copy(cam.quaternion); l.m.rotateZ(k * 0.8 + 0.3); }
      if (k >= 1) { l.m.visible = false; return false; } return true;
    });
  }
}
