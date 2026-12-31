import { BackSide, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Mesh, Scene, ShaderMaterial, SphereGeometry, Vector3, type WebGLRenderer, PMREMGenerator, BoxGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOSPHERE } from '../../config/atmosphere';
import { buildTerrainMesh, centreX, noise2, pathHalfWidth, RAVINE, terrainHeight } from '../../level/terrain';
import { rng } from '../../sim/math';
import { worldMaterial } from './materials';

export const SUN = new Vector3(...ATMOSPHERE.sunDir).normalize();

const SKY_FN = /* glsl */ `
float sh(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }
float sf(vec2 p){ float a=0.0,m=0.5; for(int i=0;i<5;i++){ a+=sn(p)*m; p=p*2.03+17.0; m*=0.5; } return a; }
vec3 koaSky(vec3 d, vec3 sun, float t){
  float h = max(d.y, 0.0), g = max(dot(d, sun), 0.0);
  vec3 low = vec3(0.60,0.36,0.23), mid = vec3(0.235,0.185,0.175), top = vec3(0.085,0.083,0.10);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.26, h)); c = mix(c, top, smoothstep(0.2, 0.85, h));
  c += vec3(1.05,0.46,0.16) * (0.30*g*g*g + 0.6*pow(g, 14.0));
  vec2 uv = d.xz / (h + 0.13);
  float smoke = sf(uv*0.75 + vec2(t*0.006, t*0.003)), smoke2 = sf(uv*1.9 - vec2(t*0.011, 0.0) + smoke*1.6);
  float cover = smoothstep(0.36, 0.74, smoke*0.65 + smoke2*0.4) * smoothstep(0.0, 0.1, h);
  vec3 cloud = mix(vec3(0.10,0.088,0.09), vec3(0.95,0.42,0.17), pow(g, 3.0)*(1.0-smoke2)*1.0 + 0.07);
  c = mix(c, cloud, cover*0.86);
  float disc = smoothstep(0.9985, 0.9991, g);
  c += vec3(7.0,3.0,1.1) * disc * (1.0 - cover*0.8);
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

export function createGround() {
  const { positions, indices, nx, nz } = buildTerrainMesh(), n = nx * nz;
  const color = new Float32Array(n * 3), surf = new Float32Array(n * 3), c = new Color();
  const path = new Color(0x6f5847), ash = new Color(0x4d4844), burnt = new Color(0x2b2420), cliff = new Color(0x6a4c38), paved = new Color(0x665d54);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const d = Math.abs(x - centreX(z)), w = pathHalfWidth(z), blot = noise2(x * 0.16 + 4, z * 0.16);
    c.copy(ash).lerp(burnt, Math.min(1, Math.max(0, blot * 1.9 - 0.7)));
    c.lerp(path, Math.max(0, 1 - Math.max(0, d - 1.3) / 2.6) * 0.85);
    if (z < -113) c.lerp(paved, 0.5);
    if (z < -158 && Math.hypot(x, z + 181) < 20) c.copy(paved).lerp(burnt, Math.max(0, blot - 0.45) * 1.2);
    const slope = Math.hypot(terrainHeight(x + 0.6, z) - terrainHeight(x - 0.6, z), terrainHeight(x, z + 0.6) - terrainHeight(x, z - 0.6)) / 1.2;
    c.lerp(cliff, Math.min(1, slope * 0.9)); if (d > w) c.multiplyScalar(0.85);
    if (z < RAVINE.near && z > RAVINE.far && y < 0) c.multiplyScalar(Math.max(0.3, 1 + y * 0.05));
    color.set([c.r, c.g, c.b], i * 3); surf.set([1, 0, slope > 0.9 ? 1 : 6], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3)); g.setAttribute('color', new BufferAttribute(color, 3)); g.setAttribute('aSurf', new BufferAttribute(surf, 3)); g.setIndex(new BufferAttribute(indices, 1)); g.computeVertexNormals();
  // Texture layers cannot be interpolated, so cliffs share the ground layer and differ by colour.
  for (let i = 0; i < n; i++) surf[i * 3 + 2] = 6;
  const m = new Mesh(g, worldMaterial({ ground: true }));
  m.receiveShadow = true;
  return m;
}

/** The palace that Ade walks toward: always on the horizon, never reachable in this slice. */
export function createVista() {
  const parts: BufferGeometry[] = [], r = rng(9), c = new Color();
  const add = (g: BufferGeometry, x: number, y: number, z: number, depth: number, hot = 0) => {
    const n = g.index ? g.toNonIndexed() : g; n.translate(x, y, z);
    const k = n.attributes.position.count, col = new Float32Array(k * 3), ph = new Float32Array(k);
    c.setRGB(depth, hot, 0); for (let i = 0; i < k; i++) { col.set([c.r, c.g, c.b], i * 3); ph[i] = 0; }
    n.setAttribute('aD', new BufferAttribute(col, 3)); n.deleteAttribute('uv'); parts.push(n);
  };
  const Z = -330;
  for (let t = 0; t < 5; t++) {
    const w = 210 - t * 38, y = 6 + t * 16;
    add(new CylinderGeometry(w * 0.66, w * 0.71, 17, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.3), 0, y, Z, 0.24 + t * 0.03);
    // Broken teeth and dark doorways give the terraces their scale.
    for (let i = 0; i < w / 6; i++) if (r() > 0.25) add(new ConeGeometry(1.7, 4 + r() * 5, 4), -w * 0.47 + i * 5.7, y + 10, Z + w * 0.135, 0.24 + t * 0.03);
    for (let i = 0; i < w / 14; i++) add(new BoxGeometry(2.4, 7 + r() * 3, 1), -w * 0.44 + i * 12.6 + r() * 3, y - 2, Z + w * 0.145 + 0.6, 0.05, r() > 0.82 ? 0.35 : 0);
  }
  for (const [x, h, w] of [[-88, 62, 11], [-58, 88, 10], [58, 82, 10], [90, 50, 11], [-26, 116, 9], [27, 74, 9]] as const) {
    add(new CylinderGeometry(w * 0.45, w, h, 9), x, h / 2, Z + 44, 0.17);
    if (h !== 74) add(new ConeGeometry(w * 0.5, 15, 9), x, h + 7, Z + 44, 0.17);
    for (let i = 0; i < 26; i++) { const a = r() * 6.28; add(new BoxGeometry(0.7, 0.7, w * 2.6), x, 12 + r() * (h - 20), Z + 44, 0.14); void a; }
  }
  // Broken sun-disc above the high terrace, still burning along the crack.
  for (const s of [-1, 1]) { const g = new CylinderGeometry(24, 24, 5, 30, 1, false, s > 0 ? 0.08 : Math.PI + 0.08, Math.PI - 0.16).rotateX(Math.PI / 2); g.rotateZ(s * -0.07); add(g, s * 1.8, 112, Z, 0.4); }
  add(new BoxGeometry(1.5, 42, 2).rotateZ(0.05), 0, 111, Z + 2.8, 0.3, 1);
  for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; if (i === 6) continue; add(new ConeGeometry(2.4, 17, 4).rotateZ(-a), Math.sin(a) * 34, 112 + Math.cos(a) * 34, Z, 0.4); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, d = 380 + r() * 120, x = Math.sin(a) * d, z = -100 + Math.cos(a) * d; add(new ConeGeometry(70 + r() * 80, 40 + r() * 75, 5, 1), x, 2, z, 0.72 + r() * 0.16); }
  const g = mergeGeometries(parts)!;
  const mat = new ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SUN }, uTime: { value: 0 } },
    vertexShader: 'attribute vec3 aD; varying vec3 vD, vW, vN; void main(){ vD=aD; vN=normal; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vD, vW, vN; uniform vec3 uSun; uniform float uTime; ${SKY_FN}
      void main(){ vec3 d=normalize(vW-cameraPosition); vec3 haze=koaSky(normalize(vec3(d.x,0.045,d.z)),uSun,uTime)*vec3(0.8,0.78,0.8);
        float lit=max(dot(normalize(vN),uSun),0.0); vec3 body=vec3(0.075,0.058,0.055)+vec3(0.5,0.22,0.09)*lit*0.6;
        float a=clamp(vD.r + 0.42*exp(-max(vW.y,0.0)*0.035),0.0,1.0);
        vec3 c=mix(body,haze,a); c+=vec3(5.0,1.3,0.25)*vD.g*(0.75+0.25*sin(uTime*0.7+vW.y*0.2)); gl_FragColor=vec4(c,1.0); }`,
  });
  const mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -5;
  return { mesh, update: (t: number) => { mat.uniforms.uTime.value = t; } };
}
