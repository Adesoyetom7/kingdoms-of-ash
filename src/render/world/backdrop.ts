import { BackSide, BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, Shape, SphereGeometry, Vector3, type WebGLRenderer } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOSPHERE } from '../../config/atmosphere';
import { buildTerrainMesh, centreX, noise2, terrainHeight, VALLEY } from '../../level/terrain';
import { edgeOf, type Placed } from '../../level/placement';
import type { LevelDef, StructureOf } from '../../level/types';
import { rng } from '../../sim/math';
import { worldMaterial } from './materials';

export const SUN = new Vector3(...ATMOSPHERE.sunDir).normalize();

const SKY_FN = /* glsl */ `
float sh(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }
float sf(vec2 p){ float a=0.0,m=0.5; for(int i=0;i<5;i++){ a+=sn(p)*m; p=p*2.03+17.0; m*=0.5; } return a; }
vec3 koaSky(vec3 d, vec3 sun, float t){
  float h = max(d.y, 0.0), g = max(dot(d, sun), 0.0);
  vec3 low = vec3(0.95,0.59,0.39), mid = vec3(0.46,0.36,0.44), top = vec3(0.13,0.18,0.33);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.24, h)); c = mix(c, top, smoothstep(0.14, 0.75, h));
  c += vec3(1.05,0.50,0.20) * (0.26*g*g*g + 0.55*pow(g, 14.0));
  vec2 uv = d.xz / (h + 0.16);
  float a = sf(uv*0.62 + vec2(t*0.005, t*0.003)), b = sf(uv*1.7 - vec2(t*0.009, 0.0) + a*1.8), w = sf(uv*vec2(0.5,2.6) + 4.0 + a);
  float body = a*0.62 + b*0.42, cover = smoothstep(0.42, 0.64, body) * smoothstep(0.0, 0.09, h), thick = smoothstep(0.42, 0.72, body);
  // Clouds are slate in the middle and catch peach and rose light along their thin edges.
  vec3 edge = mix(vec3(0.74,0.47,0.40), vec3(1.5,0.74,0.36), pow(g, 1.6)), cloud = mix(edge, mix(vec3(0.27,0.215,0.285), vec3(0.42,0.27,0.24), pow(g, 2.0)), thick);
  c = mix(c, cloud, cover*0.9);
  c += edge * 0.16 * smoothstep(0.5, 0.8, w) * smoothstep(0.02,0.12,h) * smoothstep(0.55,0.2,h) * (1.0-cover);
  float disc = smoothstep(0.9985, 0.9991, g);
  c += vec3(7.0,3.4,1.4) * disc * (1.0 - cover*0.8);
  return c;
}`;

export function createSky() {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN }, uTime: { value: 0 } },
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
  const trail = s(3.4, 1.1, d + (fine - 0.5) * 1.6), village = s(-30, -38, z) * s(-74, -68, z), yard = s(-114, -118, z), court = s(-146, -149, z);
  // The old royal road: flagstones along the middle, whole near the gates and shrine, breaking up and sinking into the earth between them.
  const near = Math.max(s(9, 0, Math.abs(z + 29)), s(12, 2, Math.abs(z + 118)), s(9, 0, Math.abs(z + 80)), s(9, 2, Math.abs(z - 13))), road = s(3.1, 1.9, d + (fine - 0.5) * 2.2) * s(-88, -86, z - 0) * (z > -88 ? 1 : 0) * Math.min(1, 0.42 + near * 0.6 + (noise2(x * 0.21 + 30, z * 0.21) - 0.5) * 1.3);
  let grass = (1 - trail * 0.95) * s(0.18, 0.5, blot + 0.18) * (1 - village * 0.62) * (1 - yard * 0.6) * (1 - court), paved = Math.max(court * (0.75 + 0.5 * fine), s(-84, -88, z) * s(-116, -112, z), yard * s(7.4, 4.6, d + (fine - 0.5) * 2.4) * (0.62 + 0.5 * fine), Math.max(0, road)), burnt = s(0.62, 0.88, blot + village * 0.08 + yard * 0.14) * (0.4 + yard * 0.3) * (1 - court * 0.7), hot = 0;
  for (const c of rot) hot = Math.max(hot, 1.15 - Math.hypot(x - c.x, z - c.z) / (c.r * 1.7));
  return [Math.max(0, grass), Math.min(1, paved), burnt, Math.max(0, hot)];
}

export function createGround(level: LevelDef) {
  const { positions, indices, nx, nz } = buildTerrainMesh(), n = nx * nz, color = new Float32Array(n * 3), surf = new Float32Array(n * 4);
  const stones = level.structures.filter((s): s is Placed => s.kind === 'asset'), rot = level.structures.filter((s) => s.kind === 'corruption'), still = level.structures.filter((s) => s.kind === 'house' || s.kind === 'tower' || s.kind === 'pillar');
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    let ao = 1; for (const s of still) { const d = Math.hypot(x - s.x, z - s.z) - s.r; if (d < 1.4) ao = Math.min(ao, 0.62 + 0.27 * Math.max(0, d)); }
    for (const s of stones) if (Math.abs(s.x - x) < 14 && Math.abs(s.z - z) < 14) { const e = edgeOf(s, x, z); if (e < 1) ao = Math.min(ao, 0.68 + 0.32 * Math.max(0, e)); }
    if (y < -4) ao *= Math.max(0.55, 1 + (y + 4) * 0.035);
    color.set([ao, ao, ao], i * 3); surf.set(groundMix(x, z, rot), i * 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3)); g.setAttribute('color', new BufferAttribute(color, 3)); g.setAttribute('aSurf', new BufferAttribute(surf, 4)); g.setIndex(new BufferAttribute(indices, 1)); g.computeVertexNormals();
  const m = new Mesh(g, worldMaterial({ ground: true }));
  m.receiveShadow = true;
  return m;
}

/** The river in the gorge and the falls that feed it. */
export function createWater() {
  const time = { value: 0 }, group = new Group(), noise = SKY_FN.slice(0, SKY_FN.indexOf('vec3 koaSky'));
  const river = new ShaderMaterial({ transparent: true, fog: false, uniforms: { uTime: time, uSun: { value: SUN } }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uSun; ${SKY_FN}
      void main(){ vec2 p=vW.xz*0.16; float a=sf(p+vec2(uTime*0.05,uTime*0.09)), b=sf(p*2.7-vec2(uTime*0.12,0.0)); vec3 v=normalize(cameraPosition-vW), n=normalize(vec3((a-0.5)*0.5,1.0,(b-0.5)*0.5));
        float f=0.06+0.94*pow(1.0-max(dot(n,v),0.0),4.0); vec3 r=reflect(-v,n); r.y=abs(r.y)+0.02; vec3 c=mix(vec3(0.018,0.05,0.055),koaSky(normalize(r),uSun,uTime),f*0.75); c+=vec3(0.5,0.46,0.44)*smoothstep(0.62,0.74,b*0.6+a*0.5)*0.35;
        float d=length(cameraPosition-vW), h=1.0-exp(-d*0.0065); gl_FragColor=vec4(mix(c,koaSky(normalize(vec3(-v.x,0.05,-v.z)),uSun,uTime)*0.62,h),0.94); }` });
  /** Where the far wall of the valley starts to rise. */
  const terrainEdge = (z: number) => { let x = 60; while (x < 108 && terrainHeight(x, z) < -4) x += 0.5; return x - 0.5; };
  const add = (w: number, d: number, x: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), river); m.position.set(x, VALLEY.water, z); group.add(m); };
  add(224, 26, 0, -101.5); add(110, 118, 57, -29);
  const fall = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, uniforms: { uTime: time }, vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec3 p=position; p.z+=sin(uv.x*9.0)*0.35+(1.0-uv.y)*(1.0-uv.y)*1.6; vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uTime; ${noise}
      void main(){ float y=vW.y; float a=sf(vec2(vUv.x*14.0,y*0.22+uTime*1.9)), b=sf(vec2(vUv.x*34.0+3.0,y*0.5+uTime*3.1)); float e=smoothstep(0.0,0.14,vUv.x+(a-0.5)*0.16)*smoothstep(1.0,0.86,vUv.x+(a-0.5)*0.16);
        float d=length(cameraPosition-vW), h=1.0-exp(-d*0.006); vec3 c=mix(vec3(0.13,0.16,0.20),vec3(0.66,0.58,0.55),smoothstep(0.3,0.75,a*0.6+b*0.5)); c=mix(c,vec3(0.40,0.28,0.26),h*0.8); gl_FragColor=vec4(c,e*(0.5+0.5*smoothstep(0.25,0.6,a+b*0.4))*mix(1.0,0.35,smoothstep(0.18,0.0,vUv.y))); }` });
  const drop = (x: number, z: number, w: number, top: number, bottom: number, yaw: number) => { const m = new Mesh(new PlaneGeometry(w, top - bottom, 16, 12), fall); m.position.set(x, (top + bottom) / 2, z); m.rotation.y = yaw; m.renderOrder = 2; group.add(m); };
  drop(-19, -109.6, 8, 9, VALLEY.water - 1, 0); drop(24, -109.4, 6, 8.5, VALLEY.water - 1, 0.1); drop(terrainEdge(-30), -30, 13, 6, VALLEY.water - 1, -1.5); drop(terrainEdge(-58), -58, 7, 7, VALLEY.water - 1, -1.6); drop(terrainEdge(-4), -4, 6, 6, VALLEY.water - 1, -1.55);
  return { group, update: (t: number) => { time.value = t; } };
}

/** The high citadel above its falls, and the broken highlands around it. Seen from everywhere, never reached in this slice. */
export function createVista() {
  const parts: BufferGeometry[] = [], r = rng(9);
  const add = (g: BufferGeometry, x: number, y: number, z: number, depth: number, hot = 0, water = 0) => {
    const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); n.translate(x, y, z);
    const k = n.attributes.position.count, col = new Float32Array(k * 3); for (let i = 0; i < k; i++) col.set([depth, hot, water], i * 3);
    n.setAttribute('aD', new BufferAttribute(col, 3)); n.deleteAttribute('uv'); parts.push(n);
  };
  const mesa = (x: number, z: number, R: number, y0: number, y1: number, depth: number, seed: number) => {
    const g = new CylinderGeometry(R * 0.92, R * 1.12, y1 - y0, 46, 9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), h = p.getY(i) / (y1 - y0) + 0.5, q = Math.hypot(p.getX(i), p.getZ(i)); if (q < 1) { p.setY(i, p.getY(i) + 3); continue; } const f = 1 + 0.2 * (noise2(a * 2.2 + seed, 1.5) - 0.5) * 2 + 0.13 * (noise2(a * 9 + seed, h * 3) - 0.5) * 2 - 0.09 * Math.floor(h * 3.2 + noise2(a * 3, seed)) * 0.33; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); if (h > 0.95) p.setY(i, p.getY(i) + noise2(a * 4, seed) * 5); }
    add(g, x, (y0 + y1) / 2, z, depth);
  };
  const keep = (x: number, y: number, z: number, w: number, h: number, depth: number, d = w) => { // a battlemented block
    add(new BoxGeometry(w, h, d), x, y + h / 2, z, depth); const n = Math.max(3, Math.round(w / 2.6)); for (let i = 0; i < n; i++) if (r() > 0.18) add(new BoxGeometry((w / n) * 0.55, 1.6 + r(), 1.4), x - w / 2 + ((i + 0.5) * w) / n, y + h + 0.8, z + d / 2 - 0.7, depth);
    for (let i = 0; i < w / 5; i++) add(new BoxGeometry(0.9, 2.6, 0.5), x + (r() - 0.5) * w * 0.8, y + h * (0.3 + r() * 0.45), z + d / 2 + 0.05, 0, r() < 0.45 ? 0.45 : 0.001);
  };
  const portal = (x: number, y: number, z: number, w: number, h: number, depth: number, hot = 0) => {
    const s = new Shape(); s.moveTo(-w, 0); s.lineTo(-w, h * (0.8 + r() * 0.3)); s.lineTo(-w * 0.4, h * 1.12); s.lineTo(w * 0.3, h * (1 + r() * 0.15)); s.lineTo(w, h * (0.7 + r() * 0.35)); s.lineTo(w, 0);
    const hole = new Shape(), q = w * 0.55; hole.moveTo(-q, 0); hole.lineTo(-q, h * 0.5); hole.quadraticCurveTo(-q, h * 0.78, 0, h * 0.94); hole.quadraticCurveTo(q, h * 0.78, q, h * 0.5); hole.lineTo(q, 0); s.holes.push(hole); add(new ExtrudeGeometry(s, { depth: w * 0.6, bevelEnabled: false, curveSegments: 6 }), x, y, z, depth); if (hot) add(new BoxGeometry(q * 2, h * 0.9, 0.5), x, y + h * 0.45, z - 0.4, 0, hot);
  };
  const Z = -345;
  mesa(0, Z, 96, -30, 34, 0.2, 3); mesa(-8, Z - 14, 62, 30, 56, 0.24, 8); mesa(-140, Z + 10, 60, -30, 30, 0.3, 5); mesa(135, Z + 20, 66, -30, 27, 0.3, 12);
  for (const [x, y, w, h, z] of [[0, 54, 34, 30, 0], [-26, 52, 18, 24, 6], [27, 52, 20, 22, 6], [-46, 38, 22, 24, 22], [47, 36, 24, 26, 22], [-14, 80, 9, 26, -6], [15, 82, 8, 18, -6], [-34, 74, 7, 18, 2], [38, 70, 8, 22, 4], [-66, 34, 14, 30, 26], [68, 33, 12, 20, 28], [-58, 36, 6, 44, 20], [57, 36, 6, 40, 20], [-20, 54, 6, 40, 12], [20, 54, 6, 40, 12]] as const) keep(x, y, Z + z, w, h, 0.17, Math.min(w, 16));
  // The great dome of the sheet, on its drum.
  add(new CylinderGeometry(17.5, 18, 8, 32), 0, 87, Z - 2, 0.17); add(new SphereGeometry(17.5, 36, 14, 0, 6.2832, 0, 1.5708).scale(1, 0.92, 1), 0, 91, Z - 2, 0.16); add(new CylinderGeometry(0.4, 1.4, 6, 8), 0, 109.5, Z - 2, 0.16);
  for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; add(new BoxGeometry(1.5, 4.6, 0.6).rotateY(a), Math.sin(a) * 17.7, 87, Z - 2 + Math.cos(a) * 17.7, 0, i % 3 === 1 ? 0.4 : 0.001); }
  portal(0, 40, Z + 34, 15, 34, 0.14, 0.9); for (const x of [-30, 30]) portal(x, 36, Z + 40, 8, 20, 0.15, 0.4);
  for (let i = 0; i < 6; i++) { portal(-90 - i * 13, 28 - i, Z + 34 + i * 2, 6.5, 26 - i * 2.2, 0.26); if (i < 5) portal(88 + i * 13, 27 - i, Z + 36 + i * 2, 6.5, 24 - i * 3, 0.26); }
  // Plateaus and watchtowers across the eastern valley and beyond the western bank.
  for (const [x, z, R, h, d] of [[185, -40, 60, 34, 0.24], [215, -150, 74, 40, 0.34], [190, 80, 60, 30, 0.34], [-190, -60, 66, 46, 0.36], [-200, -190, 70, 44, 0.4], [290, -60, 90, 56, 0.5], [-120, -260, 50, 36, 0.36], [165, -250, 44, 30, 0.36]] as const) { mesa(x, z, R, -30, h, d, x + z); for (let i = 0; i < 3; i++) { const a = r() * 6.28, q = R * 0.55 * r(); if (r() < 0.6) keep(x + Math.sin(a) * q, h, z + Math.cos(a) * q, 7 + r() * 8, 14 + r() * 18, d - 0.05); else portal(x + Math.sin(a) * q, h, z + Math.cos(a) * q, 8, 18 + r() * 8, d - 0.05); } }
  for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283, d = 430 + r() * 130, x = Math.sin(a) * d, z = -100 + Math.cos(a) * d; if (z > 60) continue; add(new ConeGeometry(80 + r() * 80, 50 + r() * 70, 7, 1), x, 6, z, 0.86 + r() * 0.1); }
  const g = mergeGeometries(parts)!;
  const mat = new ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SUN }, uTime: { value: 0 } },
    vertexShader: 'attribute vec3 aD; varying vec3 vD, vW, vN; void main(){ vD=aD; vN=normal; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vD, vW, vN; uniform vec3 uSun; uniform float uTime; ${SKY_FN}
      void main(){ vec3 d=normalize(vW-cameraPosition), n=normalize(vN); vec3 haze=koaSky(normalize(vec3(d.x,0.04,d.z)),uSun,uTime)*vec3(0.56,0.52,0.60);
        float grain=sf(vec2(vW.x+vW.z,vW.y*0.35)*0.22), crag=sf(vec2(vW.x*0.5+vW.z*0.5,vW.y*1.6)*0.13), lit=max(dot(n,uSun),0.0), side=0.5+0.5*dot(n,normalize(vec3(0.3,0.5,0.8)));
        vec3 stone=mix(vec3(0.13,0.085,0.07),vec3(0.27,0.185,0.14),grain*0.8+crag*0.5); if(n.y>0.7) stone=mix(stone,vec3(0.15,0.13,0.07),0.7);
        float strata=sf(vec2((vW.x+vW.z)*0.02,vW.y*0.55)), rift=smoothstep(0.42,0.3,sf(vec2((vW.x-vW.z*0.7)*0.16+grain,vW.y*0.03))); if(n.y<0.7) stone*=(0.55+0.9*strata)*(1.0-0.6*rift);
        vec3 body=stone*(vec3(0.42,0.38,0.48)*(0.5+side)+vec3(2.2,1.15,0.6)*lit)*(0.55+0.7*crag);
        float a=clamp(vD.r*1.25+0.5*exp(-max(vW.y+6.0,0.0)*0.04),0.0,1.0);
        vec3 c=mix(body,haze,a); if(vD.g>0.0) c=mix(vec3(0.02),vec3(3.2,1.5,0.5)*vD.g*(0.85+0.15*sin(uTime*0.9+vW.x)),step(0.01,vD.g)); gl_FragColor=vec4(c,1.0); }`,
  });
  const mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -5;
  return { mesh, update: (t: number) => { mat.uniforms.uTime.value = t; } };
}
