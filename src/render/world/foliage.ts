import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centreX, noise2, pathHalfWidth, RAVINE, terrainHeight } from '../../level/terrain';
import type { LevelDef } from '../../level/types';
import { rng } from '../../sim/math';
import { clothTexture } from '../character/material';

const windVertex = (amount: string) => `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec3 iw = instanceMatrix[3].xyz;
  #else
  vec3 iw = position;
  #endif
  float sway = sin(uTime*1.9 + iw.x*0.7 + iw.z*0.5) * 0.6 + sin(uTime*4.3 + iw.x*2.1) * 0.25;
  ${amount}`;

/** Scorched grass, embers of a savannah. Instanced in strips along the path so distant strips cull. */
export function createGrass(density: number) {
  const group = new Group(), r = rng(77), time = { value: 0 };
  const blades: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const h = 0.24 + r() * 0.4, a = r() * 6.28, l = 0.08 + r() * 0.2, x = (r() - 0.5) * 0.3, z = (r() - 0.5) * 0.3, dx = Math.cos(a), dz = Math.sin(a), w = 0.014;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([x - dx * w, 0, z - dz * w, x + dx * w, 0, z + dz * w, x - dz * l * 0.35, h * 0.6, z + dx * l * 0.35, x + dx * w * 0.8 - dz * l * 0.35, h * 0.6, z + dx * l * 0.35, x - dz * l, h, z + dx * l]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(Array.from({ length: 5 }, () => [0, 1, 0]).flat()), 3));
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); blades.push(g);
  }
  const geo = mergeGeometries(blades)!;
  const mat = new MeshStandardMaterial({ side: DoubleSide, roughness: 1 });
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', windVertex('transformed.x += sway * position.y * position.y * 0.9;')); };
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), c = new Color(), dry = new Color(0x8a6a42), burnt = new Color(0x2a211b);
  for (let z0 = 14; z0 > -158; z0 -= 26) {
    const list: Matrix4[] = [], cols: Color[] = [];
    for (let i = 0; i < 900 * density; i++) {
      const z = z0 - r() * 26, w = pathHalfWidth(z), x = centreX(z) + (r() - 0.5) * 2 * (w + 4.5), d = Math.abs(x - centreX(z));
      if (z < RAVINE.near + 3 && z > RAVINE.far - 3) continue;
      if (z < -146 || d < 1.7 + r() * 1.5) continue;
      if (Math.hypot(terrainHeight(x + 0.4, z) - terrainHeight(x - 0.4, z), terrainHeight(x, z + 0.4) - terrainHeight(x, z - 0.4)) > 0.45) continue;
      const patch = noise2(x * 0.22 + 8, z * 0.22); if (patch < 0.38 + r() * 0.2) continue;
      const s = 0.7 + r() * 0.9;
      list.push(m.compose(new Vector3(x, terrainHeight(x, z) - 0.02, z), q.setFromAxisAngle(up, r() * 6.28), new Vector3(s, s * (0.7 + r() * 0.7), s)).clone());
      cols.push(c.copy(burnt).lerp(dry, r() * 0.8 * patch).clone());
    }
    if (!list.length) continue;
    const im = new InstancedMesh(geo, mat, list.length);
    list.forEach((x, i) => { im.setMatrixAt(i, x); im.setColorAt(i, cols[i]); });
    im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // Loose stones break up the ground plane.
  const sm = new MeshStandardMaterial({ color: 0x5d5148, roughness: 1, flatShading: true }), stones = new InstancedMesh(new IcosahedronGeometry(0.12, 0), sm, 900);
  for (let i = 0; i < 900; i++) {
    let z = 12 - r() * 210; if (z < RAVINE.near + 3 && z > RAVINE.far - 4) z -= 30;
    const x = centreX(z) + (r() - 0.5) * 2 * (pathHalfWidth(z) + 3), s = 0.3 + r() ** 3 * 2.6;
    stones.setMatrixAt(i, m.compose(new Vector3(x, terrainHeight(x, z) + 0.01, z), q.setFromAxisAngle(new Vector3(r(), r(), r()).normalize(), r() * 6), new Vector3(s, s * 0.6, s * (0.7 + r() * 0.5))));
  }
  stones.receiveShadow = true; stones.frustumCulled = false; group.add(stones);
  return { group, update: (t: number) => { time.value = t; } };
}

export function createBanners(level: LevelDef) {
  const time = { value: 0 }, group = new Group();
  const mat = new MeshStandardMaterial({ map: clothTexture('royal'), side: DoubleSide, roughness: 0.95, alphaTest: 0.45 });
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hang = 1.0 - uv.y; float ph = uTime*2.1 + modelMatrix[3].x + modelMatrix[3].z; transformed.z += hang * (0.22*sin(ph + hang*4.0) + 0.12*sin(ph*2.3 + uv.x*3.0)); transformed.x += hang*hang*0.12*sin(ph*0.7);'); };
  const geo = new PlaneGeometry(1.35, 2.7, 6, 14).translate(0, -1.35, 0);
  for (const s of level.structures) {
    if (s.kind !== 'banner') continue;
    const m = new Mesh(geo, mat); m.position.set(s.x, (s.y ?? terrainHeight(s.x, s.z)) + s.h - 0.28, s.z); m.rotation.y = s.yaw; m.castShadow = true; group.add(m);
  }
  return { group, update: (t: number) => { time.value = t; } };
}
