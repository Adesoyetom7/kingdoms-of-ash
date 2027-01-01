import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, type WebGLRenderer } from 'three';
import { ATMOSPHERE } from '../../config/atmosphere';
import { buildTerrainMesh, centreX, noise2, terrainHeight, VALLEY } from '../../level/terrain';
import { curveSegments } from '../../level/colliders';
import { edgeOf, type Placed } from '../../level/placement';
import type { LevelDef, StructureOf } from '../../level/types';
import { FLASH, SKY } from '../effects/weather';
import { worldMaterial } from './materials';

export const SUN = new Vector3(...ATMOSPHERE.sunDir).normalize();

export const SKY_FN = /* glsl */ `
float sh(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }
float sf(vec2 p){ float a=0.0,m=0.5; for(int i=0;i<5;i++){ a+=sn(p)*m; p=p*2.03+17.0; m*=0.5; } return a; }
uniform float uFlash; uniform vec3 uSky;
vec3 koaSky(vec3 d, vec3 sun, float t){
  // A closed lid of cloud. Light leaks through where it is thin, and a colder band of distance lies along the horizon.
  float h = max(d.y, 0.0), g = max(dot(d, sun), 0.0);
  vec2 uv = d.xz / (h + 0.22);
  float a = sf(uv*0.55 + vec2(t*0.006, t*0.003)), b = sf(uv*1.5 - vec2(t*0.010, 0.0) + a*1.9), w = sf(uv*vec2(0.45,2.2) + 4.0 + a);
  float thick = smoothstep(0.30, 0.72, a*0.62 + b*0.46);
  vec3 thin = vec3(0.265,0.305,0.355), deep = vec3(0.045,0.056,0.074), c = mix(thin, deep, thick);
  c *= mix(0.92, 0.66, smoothstep(0.1, 0.9, h));
  c += vec3(0.50,0.47,0.41) * pow(g, 6.0) * (1.0 - thick*0.75) + vec3(0.06,0.06,0.055) * g * g;
  vec3 low = mix(vec3(0.150,0.180,0.215), vec3(0.42,0.31,0.20), pow(g, 2.5)); // the faintest warmth, low and far away
  c = mix(low, c, smoothstep(0.0, 0.26, h + (w - 0.5)*0.10));
  c += vec3(0.55,0.62,0.75) * uFlash * smoothstep(0.35, 0.75, b) * (0.35 + thick);
  return c * uSky;
}`;

export function createSky() {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN }, uTime: { value: 0 }, uFlash: FLASH, uSky: SKY },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun; uniform float uTime; ${SKY_FN}\nvoid main(){ gl_FragColor = vec4(koaSky(normalize(vDir), uSun, uTime), 1.0); }`,
  });
  const mesh = new Mesh(new SphereGeometry(50, 32, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, update: (t: number) => { mat.uniforms.uTime.value = t; } };
}
/** Reflections for bronze and steel come from the same sky. */
export function skyEnvironment(gl: WebGLRenderer) {
  const s = new Scene(), sky = createSky();
  s.add(sky.mesh);
  const p = new PMREMGenerator(gl), t = p.fromScene(s, 0.02, 0.1, 100).texture;
  p.dispose();
  return t;
}

/** What the ground is made of at a point: dry grass, paving, burnt earth, corruption. Bare laterite is whatever is left. */
export function groundMix(x: number, z: number, rot: readonly StructureOf<'corruption'>[]): [number, number, number, number] {
  const d = Math.abs(x - centreX(z)), blot = noise2(x * 0.14 + 4, z * 0.14), fine = noise2(x * 0.5, z * 0.5), s = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** 1 between two places along the road, easing out over `e` metres. */
  const span = (from: number, to: number, e = 6) => s(from + e, from, z) * s(to - e, to, z);
  const village = span(-36, -70), camp = span(-94, -113), yard = span(-244, -272, 4), drill = span(-310, -331, 4), holy = span(-341, -401, 4), field = span(-409, -436, 4), court = s(-436, -439, z);
  const trail = s(3.4, 1.1, d + (fine - 0.5) * 1.6), round = s(13.5, 11, Math.hypot(x, z + 258) + (fine - 0.5) * 2);
  // The old royal road: flagstones along the middle, whole near the gates and shrines, breaking up and sinking into the earth between them. Under the trees nobody ever laid one.
  const near = Math.max(...[13, -29, -63, -170, -237, -277, -308].map((g) => s(10, 0, Math.abs(z - g)))), road = s(3.1, 1.9, d + (fine - 0.5) * 2.2) * (z > -74 || (z < -160 && z > -312) ? 1 : 0) * Math.min(1, 0.36 + near * 0.62 + (noise2(x * 0.21 + 30, z * 0.21) - 0.5) * 1.4);
  const paved = Math.max(court * (0.75 + 0.5 * fine), span(-276, -282, 2), yard * round * (0.5 + 0.75 * fine), drill * s(12, 8, d + (fine - 0.5) * 4) * (0.35 + 0.8 * fine), holy * s(16, 11, d + (fine - 0.5) * 3) * (0.58 + 0.62 * fine), field * s(7.4, 4.6, d + (fine - 0.5) * 2.4) * (0.55 + 0.5 * fine), Math.max(0, road));
  const grass = (1 - trail * 0.95) * s(0.18, 0.5, blot + 0.18) * (1 - village * 0.62) * (1 - camp * 0.55) * (1 - Math.max(yard * 0.75, drill * 0.5, field * 0.6)) * (1 - holy * 0.35) * (1 - court);
  const burnt = s(0.62, 0.88, blot + village * 0.08 + field * 0.14 + yard * 0.08 + drill * 0.1) * (0.4 + Math.max(field, yard) * 0.3) * (1 - court * 0.7) * (1 - holy * 0.7) * (z < -76 && z > -160 ? 0.35 : 1); let hot = 0;
  for (const c of rot) hot = Math.max(hot, 1.15 - Math.hypot(x - c.x, z - c.z) / (c.r * 1.7));
  return [Math.max(0, grass), Math.min(1, paved), burnt, Math.max(0, hot)];
}

/** The ground as it is seen: a metre apart where anyone walks, three metres apart on the hills. What feet stand on keeps every metre. */
function thin(g: ReturnType<typeof buildTerrainMesh>) {
  const cols: number[] = []; for (let c = 0; c < g.nx; c++) { const x = Math.abs(g.positions[c * 3]); if (x <= 27 || c === g.nx - 1 || c % 3 === 0) cols.push(c); }
  const nx = cols.length, positions = new Float32Array(nx * g.nz * 3), indices = new Uint32Array((nx - 1) * (g.nz - 1) * 6);
  for (let j = 0; j < g.nz; j++) cols.forEach((c, i) => positions.set(g.positions.subarray((j * g.nx + c) * 3, (j * g.nx + c) * 3 + 3), (j * nx + i) * 3));
  let k = 0; for (let j = 0; j < g.nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const p = j * nx + i, q = p + nx; indices.set([p, q, p + 1, p + 1, q, q + 1], k); k += 6; }
  return { positions, indices, nx, nz: g.nz };
}

/** The ground, in lengths along the road so that what is behind the camera is never drawn. */
export function createGround(level: LevelDef) {
  const { positions, nx, nz, indices } = thin(buildTerrainMesh()), n = nx * nz, color = new Float32Array(n * 3), surf = new Float32Array(n * 4);
  const stones = level.structures.filter((s): s is Placed => s.kind === 'asset'), rot = level.structures.filter((s) => s.kind === 'corruption');
  const still = level.structures.flatMap((s): [number, number, number][] => (s.kind === 'house' || s.kind === 'tower' || s.kind === 'pillar' ? [[s.x, s.z, s.r]] : s.kind === 'earthTower' ? [[s.x, s.z, s.w * 0.6]] : s.kind === 'granary' ? [[s.x, s.z, s.h * 0.34]] : s.kind === 'tree' ? [[s.x, s.z, s.r]] : s.kind === 'curve' ? curveSegments(s).map((p): [number, number, number] => [p.x, p.z, 0.7]) : []));
  const row = <T extends { z: number } | number[]>(l: T[], z: number, r: number) => l.filter((s) => Math.abs((Array.isArray(s) ? s[1] : s.z) - z) < r); let sNear: Placed[] = [], tNear: [number, number, number][] = [], rNear: typeof rot = [];
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2]; if (i % nx === 0) { sNear = row(stones, z, 14); tNear = row(still, z, 6); rNear = row(rot, z, 6); }
    let ao = 1; for (const s of tNear) { const d = Math.hypot(x - s[0], z - s[1]) - s[2]; if (d < 1.4) ao = Math.min(ao, 0.62 + 0.27 * Math.max(0, d)); }
    for (const s of sNear) if (Math.abs(s.x - x) < 14) { const e = edgeOf(s, x, z); if (e < 1) ao = Math.min(ao, 0.68 + 0.32 * Math.max(0, e)); }
    if (y < -4) ao *= Math.max(0.55, 1 + (y + 4) * 0.035);
    color.set([ao, ao, ao], i * 3); surf.set(groundMix(x, z, rNear), i * 4);
  }
  const whole = new BufferGeometry(); whole.setAttribute('position', new BufferAttribute(positions, 3)); whole.setIndex(new BufferAttribute(indices, 1)); whole.computeVertexNormals(); const normal = whole.attributes.normal.array as Float32Array;
  const group = new Group(), mat = worldMaterial({ ground: true }), STEP = 48, cut = (a: Float32Array, k: number, r0: number, r1: number) => new BufferAttribute(a.slice(r0 * nx * k, r1 * nx * k), k);
  for (let r0 = 0; r0 < nz - 1; r0 += STEP) {
    const rows = Math.min(STEP, nz - 1 - r0), g = new BufferGeometry(); g.setAttribute('position', cut(positions, 3, r0, r0 + rows + 1)); g.setAttribute('normal', cut(normal, 3, r0, r0 + rows + 1)); g.setAttribute('color', cut(color, 3, r0, r0 + rows + 1)); g.setAttribute('aSurf', cut(surf, 4, r0, r0 + rows + 1));
    g.setIndex(new BufferAttribute(indices.slice(0, rows * (nx - 1) * 6), 1)); g.computeBoundingSphere(); const m = new Mesh(g, mat); m.receiveShadow = true; group.add(m);
  }
  return group;
}

/** The river in the gorge and the falls that feed it. */
export function createWater() {
  const time = { value: 0 }, group = new Group(), noise = SKY_FN.slice(0, SKY_FN.indexOf('uniform float uFlash'));
  const river = new ShaderMaterial({ transparent: true, fog: false, uniforms: { uTime: time, uSun: { value: SUN }, uFlash: FLASH, uSky: SKY }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uSun; ${SKY_FN}
      void main(){ vec2 p=vW.xz*0.16; float a=sf(p+vec2(uTime*0.05,uTime*0.09)), b=sf(p*2.7-vec2(uTime*0.12,0.0)); vec3 v=normalize(cameraPosition-vW), n=normalize(vec3((a-0.5)*0.5,1.0,(b-0.5)*0.5));
        float f=0.06+0.94*pow(clamp(1.0-max(dot(n,v),0.0),0.0,1.0),4.0); vec3 r=reflect(-v,n); r.y=abs(r.y)+0.02; vec3 c=mix(vec3(0.02,0.04,0.045),koaSky(normalize(r),uSun,uTime),f*0.7); c+=vec3(0.44,0.47,0.5)*smoothstep(0.62,0.74,b*0.6+a*0.5)*0.35;
        float d=length(cameraPosition-vW), h=1.0-exp(-d*0.0065); gl_FragColor=vec4(mix(c,koaSky(normalize(vec3(-v.x,0.05,-v.z)),uSun,uTime)*0.8,h),0.94); }` });
  /** Where the far wall of the valley starts to rise. */
  const terrainEdge = (z: number) => { let x = 60; while (x < 108 && terrainHeight(x, z) < -4) x += 0.5; return x - 0.5; };
  const add = (w: number, d: number, x: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), river); m.position.set(x, VALLEY.water, z); group.add(m); };
  add(224, 30, 0, -292.3); add(110, 118, 57, -29); add(110, 92, 57, -202);
  const fall = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, uniforms: { uTime: time }, vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec3 p=position; p.z+=sin(uv.x*9.0)*0.35+(1.0-uv.y)*(1.0-uv.y)*1.6; vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uTime; ${noise}
      void main(){ float y=vW.y; float a=sf(vec2(vUv.x*14.0,y*0.22+uTime*1.9)), b=sf(vec2(vUv.x*34.0+3.0,y*0.5+uTime*3.1)); float e=smoothstep(0.0,0.14,vUv.x+(a-0.5)*0.16)*smoothstep(1.0,0.86,vUv.x+(a-0.5)*0.16);
        float d=length(cameraPosition-vW), h=1.0-exp(-d*0.006); vec3 c=mix(vec3(0.14,0.17,0.20),vec3(0.60,0.64,0.68),smoothstep(0.3,0.75,a*0.6+b*0.5)); c=mix(c,vec3(0.33,0.37,0.41),h*0.8); gl_FragColor=vec4(c,e*(0.5+0.5*smoothstep(0.25,0.6,a+b*0.4))*mix(1.0,0.35,smoothstep(0.18,0.0,vUv.y))); }` });
  const drop = (x: number, z: number, w: number, top: number, bottom: number, yaw: number) => { const m = new Mesh(new PlaneGeometry(w, top - bottom, 16, 12), fall); m.position.set(x, (top + bottom) / 2, z); m.rotation.y = yaw; m.renderOrder = 2; group.add(m); };
  drop(-23, -302.6, 8, 8, VALLEY.water - 1, 0); drop(24, -302.4, 6, 7.5, VALLEY.water - 1, 0.1); drop(terrainEdge(-186), -186, 11, 6, VALLEY.water - 1, -1.5); drop(terrainEdge(-214), -214, 7, 7, VALLEY.water - 1, -1.6); drop(terrainEdge(-30), -30, 13, 6, VALLEY.water - 1, -1.5); drop(terrainEdge(-58), -58, 7, 7, VALLEY.water - 1, -1.6); drop(terrainEdge(-4), -4, 6, 6, VALLEY.water - 1, -1.55);
  return { group, update: (t: number) => { time.value = t; } };
}
