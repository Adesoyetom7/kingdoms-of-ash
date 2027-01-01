import { BoxGeometry, BufferAttribute, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Mesh, ShaderMaterial, Shape, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise2 } from '../../level/terrain';
import { rng } from '../../sim/math';
import { FLASH, SKY } from '../effects/weather';
import { SKY_FN, SUN } from './backdrop';

/** The high citadel on its rock, and the granite hills around it. Seen from everywhere, never reached: it draws back as Ade comes on, almost at his pace, as far things seem to, and always stands well behind the last court. */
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
  /** A mass of packed earth: battered walls, soft corners, and a row of points where its buttresses come through the roof. Nothing here is a castle. */
  const keep = (x: number, y: number, z: number, w: number, h: number, depth: number, d = w) => {
    const g = new CylinderGeometry(0.39, 0.5, 1, 28, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), a = Math.atan2(X, Z), sq = Math.hypot(X, Z) < 0.01 ? 1 : 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 7) + Math.pow(Math.abs(Math.sin(a)), 7), 1 / 7); p.setXYZ(i, X * sq * w, (p.getY(i) + 0.5) * h, Z * sq * d); } add(g, x, y, z, depth);
    const n = Math.max(2, Math.round(w / 3.4)); for (let i = 0; i <= n; i++) { const u = i / n - 0.5, hh = 1.5 + h * 0.05 + r() * 0.7 + (i % 2 ? 0 : 0.9); add(new SphereGeometry(1, 7, 5, 0, 6.2832, 0, 1.5708).scale(0.8, hh, 0.8), x + u * w * 0.8, y + h - 0.2, z + d * 0.39, depth); add(new CylinderGeometry(0.5, 0.95, h * 1.02, 6).rotateX(-Math.atan2(d * 0.11, h)), x + u * w * 0.88, y + h * 0.5, z + d * 0.46, depth); }
    for (let k = 1; k < 4; k++) for (let i = 0; i < n * 2; i++) add(new BoxGeometry(0.22, 0.22, 1.5), x + ((i + 0.5) / (n * 2) - 0.5) * w * 0.8, y + h * (0.24 * k + 0.08), z + d * (0.47 - 0.02 * k), depth * 0.8);
    for (let i = 0; i < w / 6; i++) add(new BoxGeometry(0.7, 1.9, 0.6), x + (r() - 0.5) * w * 0.7, y + h * (0.35 + r() * 0.4), z + d * 0.47, 0, r() < 0.4 ? 0.45 : 0.001);
  };
  /** A bald granite hill. */
  const dome = (x: number, z: number, R: number, y0: number, h: number, depth: number, seed: number) => { const g = new SphereGeometry(1, depth > 0.8 ? 18 : 30, depth > 0.8 ? 7 : 12, 0, 6.2832, 0, 1.62), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = Math.max(0, p.getY(i)), Z = p.getZ(i), a = Math.atan2(X, Z), f = 1 + 0.26 * (noise2(a * 1.5 + seed, 2) - 0.5) + 0.1 * (noise2(a * 5 + seed, Y * 3) - 0.5); p.setXYZ(i, X * R * f, Math.pow(Y, 0.72) * h * (0.9 + 0.25 * noise2(X * 2 + seed, Z * 2)), Z * R * f); } add(g, x, y0, z, depth); };
  /** A great drystone ring with its solid cone tower. */
  const ring = (x: number, y: number, z: number, R: number, h: number, depth: number) => { const g = new CylinderGeometry(R * 0.985, R, h, 46, 1, true, 0.5, 5.3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) - h * 0.35 * noise2(Math.atan2(p.getX(i), p.getZ(i)) * 2, x)); add(g, x, y + h / 2, z, depth); add(new CylinderGeometry(R * 0.07, R * 0.16, h * 1.25, 16), x + R * 0.5, y + h * 0.62, z + R * 0.35, depth - 0.02); };
  const portal = (x: number, y: number, z: number, w: number, h: number, depth: number, hot = 0) => {
    const s = new Shape(); s.moveTo(-w, 0); s.lineTo(-w, h * (0.8 + r() * 0.3)); s.lineTo(-w * 0.4, h * 1.12); s.lineTo(w * 0.3, h * (1 + r() * 0.15)); s.lineTo(w, h * (0.7 + r() * 0.35)); s.lineTo(w, 0);
    const hole = new Shape(), q = w * 0.55; hole.moveTo(-q, 0); hole.lineTo(-q, h * 0.5); hole.quadraticCurveTo(-q, h * 0.78, 0, h * 0.94); hole.quadraticCurveTo(q, h * 0.78, q, h * 0.5); hole.lineTo(q, 0); s.holes.push(hole); add(new ExtrudeGeometry(s, { depth: w * 0.6, bevelEnabled: false, curveSegments: 6 }), x, y, z, depth); if (hot) add(new BoxGeometry(q * 2, h * 0.9, 0.5), x, y + h * 0.45, z - 0.4, 0, hot);
  };
  const Z = -345;
  mesa(0, Z, 96, -30, 34, 0.2, 3); mesa(-8, Z - 14, 62, 30, 56, 0.24, 8); dome(-140, Z + 10, 66, -30, 74, 0.3, 5); dome(138, Z + 20, 70, -30, 66, 0.3, 12); dome(-205, Z + 50, 60, -30, 96, 0.42, 21); dome(214, Z - 20, 74, -30, 108, 0.46, 33);
  for (const [x, y, w, h, z] of [[0, 54, 34, 30, 0], [-26, 52, 18, 24, 6], [27, 52, 20, 22, 6], [-46, 38, 22, 24, 22], [47, 36, 24, 26, 22], [-14, 80, 9, 26, -6], [15, 82, 8, 18, -6], [-34, 74, 7, 18, 2], [38, 70, 8, 22, 4], [-66, 34, 14, 30, 26], [68, 33, 12, 20, 28], [-58, 36, 6, 44, 20], [57, 36, 6, 40, 20], [-20, 54, 6, 40, 12], [20, 54, 6, 40, 12]] as const) keep(x, y, Z + z, w, h, 0.17, Math.min(w, 16));
  // The great dome of the sheet, on its drum.
  add(new CylinderGeometry(17.5, 18, 8, 32), 0, 87, Z - 2, 0.17); add(new SphereGeometry(17.5, 36, 14, 0, 6.2832, 0, 1.5708).scale(1, 0.92, 1), 0, 91, Z - 2, 0.16); add(new CylinderGeometry(0.4, 1.4, 6, 8), 0, 109.5, Z - 2, 0.16);
  for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; add(new BoxGeometry(1.5, 4.6, 0.6).rotateY(a), Math.sin(a) * 17.7, 87, Z - 2 + Math.cos(a) * 17.7, 0, i % 3 === 1 ? 0.4 : 0.001); }
  portal(0, 40, Z + 34, 15, 34, 0.14, 0.9); for (const x of [-30, 30]) portal(x, 36, Z + 40, 8, 20, 0.15, 0.4);
  for (let i = 0; i < 6; i++) { portal(-90 - i * 13, 28 - i, Z + 34 + i * 2, 6.5, 26 - i * 2.2, 0.26); if (i < 5) portal(88 + i * 13, 27 - i, Z + 36 + i * 2, 6.5, 24 - i * 3, 0.26); }
  // Granite hills and ruined enclosures across the valley and beyond the western bank.
  for (const [x, z, R, h, d] of [[185, -40, 60, 66, 0.24], [215, -150, 74, 84, 0.34], [190, 80, 60, 58, 0.34], [-190, -60, 66, 92, 0.36], [-200, -190, 70, 88, 0.4], [290, -60, 90, 120, 0.5], [-120, -260, 50, 66, 0.36], [165, -250, 44, 58, 0.36], [-250, 20, 70, 100, 0.48]] as const) { dome(x, z, R, -30, h, d, x + z); if (R > 64) dome(x + R * 0.9, z + 20, R * 0.5, -30, h * 0.72, d, x * 2 + z); }
  ring(150, -2, -70, 17, 9, 0.22); ring(-118, 14, -205, 15, 9, 0.3); ring(128, 8, -215, 14, 8, 0.3); for (const [x, y, z, w, h] of [[139, -4, -40, 7, 17], [157, -4, -108, 6, 13], [-128, 14, -120, 8, 19], [-116, 12, -130, 6, 12], [144, 0, -182, 8, 20]] as const) keep(x, y, z, w, h, 0.25);
  for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283, d = 430 + r() * 130, x = Math.sin(a) * d, z = -100 + Math.cos(a) * d; if (z > 60) continue; dome(x, z, 60 + r() * 60, -20, 60 + r() * 70, 0.86 + r() * 0.1, i * 3.7); }
  const g = mergeGeometries(parts)!;
  const mat = new ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SUN }, uTime: { value: 0 }, uFlash: FLASH, uSky: SKY },
    vertexShader: 'attribute vec3 aD; varying vec3 vD, vW, vN, vL; void main(){ vD=aD; vL=position; vN=normal; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vD, vW, vN, vL; uniform vec3 uSun; uniform float uTime; ${SKY_FN}
      void main(){ vec3 d=normalize(vW-cameraPosition), n=normalize(vN); vec3 haze=koaSky(normalize(vec3(d.x,0.04,d.z)),uSun,uTime)*vec3(0.86,0.88,0.90);
        float grain=sf(vec2(vL.x+vL.z,vL.y*0.35)*0.22), crag=sf(vec2(vL.x*0.5+vL.z*0.5,vL.y*1.6)*0.13), lit=max(dot(n,uSun),0.0), side=0.5+0.5*dot(n,normalize(vec3(0.3,0.5,0.8)));
        vec3 stone=mix(vec3(0.075,0.062,0.053),vec3(0.185,0.145,0.115),grain*0.8+crag*0.5); if(n.y>0.7) stone=mix(stone,vec3(0.09,0.10,0.075),0.7);
        float strata=sf(vec2((vL.x+vL.z)*0.11,vL.y*0.035)), rift=smoothstep(0.42,0.3,sf(vec2((vL.x-vL.z*0.7)*0.16+grain,vL.y*0.03))); if(n.y<0.7) stone*=(0.55+0.9*strata)*(1.0-0.6*rift);
        vec3 body=stone*(vec3(0.44,0.48,0.53)*(0.5+side)+vec3(0.55,0.55,0.53)*lit)*(0.55+0.7*crag);
        float a=clamp(vD.r*1.12+0.42*exp(-max(vW.y+6.0,0.0)*0.045),0.0,1.0);
        vec3 c=mix(body,haze,a); if(vD.g>0.0) c=mix(vec3(0.02),vec3(0.62,0.24,0.075)*vD.g*(0.85+0.15*sin(uTime*0.9+vW.x))*(0.35+1.1*smoothstep(0.75,0.2,grain)*(0.55+0.45*crag)),step(0.01,vD.g)); gl_FragColor=vec4(c,1.0); }`,
  });
  const mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -5;
  return { mesh, update: (t: number, camZ: number) => { mat.uniforms.uTime.value = t; mesh.position.z = Math.min(0, camZ) * 0.86; } };
}
