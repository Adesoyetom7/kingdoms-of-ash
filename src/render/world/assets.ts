import { LITE } from '../../config/quality';
import { PHONE } from '../../state/device';
import { distantCopy, lighten, lightenReady } from './lighten';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Frustum, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Sphere, Vector3, type Camera, type WebGLRenderer } from 'three';
import { ATMOSPHERE } from '../../config/atmosphere';
import { ASSETS, LYING, type AssetId } from '../../config/environment';
import { footOf, shapeOf, type Placed } from '../../level/placement';
import type { LevelDef, StructureOf } from '../../level/types';
import { gltf } from '../character/glb/gltf';
import { WET } from '../effects/weather';
import { fetchGlb, sharpen } from '../character/native/heroModel';

/** One official asset, loaded once: a material shared by every copy, and for each shape its meshes from full detail to lightest. */
interface Loaded { material: MeshStandardMaterial; shapes: Map<string, BufferGeometry[]> }
const loaded = new Map<AssetId, Loaded>(); let pending: Promise<void> | null = null;
export const hasAsset = (id: AssetId) => loaded.has(id);

/** Quantized data back to plain numbers with the file's own scale applied, so every copy can share one simple matrix. */
function plain(m: Mesh): BufferGeometry {
  const g = new BufferGeometry(), src = m.geometry, n = src.attributes.position.count, v = new Vector3(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  m.updateWorldMatrix(true, false);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3); v.fromBufferAttribute(src.attributes.normal, i).normalize().toArray(N, i * 3); U[i * 2] = src.attributes.uv.getX(i); U[i * 2 + 1] = src.attributes.uv.getY(i); }
  const map = (m.material as MeshStandardMaterial).map; // the file may keep a scale for its compressed texture coordinates
  if (map) { map.updateMatrix(); const t = new Vector3(); for (let i = 0; i < n; i++) { t.set(U[i * 2], U[i * 2 + 1], 1).applyMatrix3(map.matrix); U[i * 2] = t.x; U[i * 2 + 1] = t.y; } }
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('uv', new BufferAttribute(U, 2)); g.setIndex(src.index!.clone()); g.computeBoundingSphere(); src.dispose(); return g;
}
function mirrored(g: BufferGeometry) {
  const o = g.clone(), p = o.attributes.position, n = o.attributes.normal, x = o.index!; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (let i = 0; i < x.count; i += 3) { const a = x.getX(i + 1); x.setX(i + 1, x.getX(i + 2)); x.setX(i + 2, a); } return o;
}

/** Fetches every asset in the list once. A missing file is normal in a public copy: the older kit then builds a stand-in. */
export function loadEnvironment(gl: WebGLRenderer | null): Promise<void> {
  return (pending ??= Promise.all([lightenReady(), ...(Object.keys(ASSETS) as AssetId[]).map(async (id) => {
    const d = await fetchGlb(ASSETS[id].url); if (!d) return;
    const { scene } = await gltf().parseAsync(d, ''), shapes = new Map<string, BufferGeometry[]>(); let material: MeshStandardMaterial | null = null;
    scene.updateMatrixWorld(true);
    for (const o of scene.children) { const m = (o as Mesh).isMesh ? (o as Mesh) : (o.children[0] as Mesh), [name, level] = (o.name || m.name).split('_'); material ??= m.material as MeshStandardMaterial; let s = shapes.get(name); if (!s) shapes.set(name, (s = [])); s[+level] = plain(m); }
    for (const s of shapes.values()) { const last = s[s.length - 1]; if (last.index!.count > 9000) { const f = distantCopy(last, 0.3); if (f) s.push(f); } }
    sharpen(gl, scene); for (const t of [material!.map, material!.normalMap, material!.roughnessMap]) if (t) { t.repeat.set(1, 1); t.offset.set(0, 0); t.updateMatrix(); }
    loaded.set(id, { material: weathered(material!), shapes });
  })]).then(() => undefined).catch((e) => console.error('Could not load the official environment; using the older kit.', e)));
}

/** The asset's own textures, with dust gathering at the foot and on top so it belongs to the ground it stands on. */
function weathered(src: MeshStandardMaterial) {
  const m = src.clone(); m.side = DoubleSide; m.metalness = Math.min(m.metalness, 1); m.envMapIntensity = 0.8;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = WET;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAw; varying float vAy; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 aM = modelMatrix;\n#ifdef USE_INSTANCING\naM = modelMatrix * instanceMatrix;\n#endif\nvAw = (aM * vec4(position, 1.0)).xyz; vAy = vAw.y - aM[3].y; vUp = normalize(mat3(aM) * normal).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAw; varying float vAy; varying float vUp; uniform float uWet;
        float ah(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        float an(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(ah(i),ah(i+vec2(1,0)),f.x),mix(ah(i+vec2(0,1)),ah(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float big = an(vAw.xz * 0.5 + vAw.y * 0.35) * 0.6 + an(vAw.xz * 2.1 - vAw.y * 1.3) * 0.4;
        float foot = smoothstep(0.75, 0.0, vAy + (big - 0.5) * 0.7), ledge = smoothstep(0.7, 0.98, vUp + (big - 0.5) * 0.4) * 0.35;
        diffuseColor.rgb *= 0.86 + 0.28 * big; float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), hot = clamp((diffuseColor.r - diffuseColor.b) * 3.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * vec3(1.04, 1.0, 0.94), 0.2 + 0.42 * hot); // painted under a desert sun; this is a land of rain and ash
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.13, 0.12) * (0.7 + 0.6 * big), max(foot * 0.55, ledge));
        diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(-0.1, 0.55, vAy));
        float moss = smoothstep(0.5, 0.95, vUp + (big - 0.5) * 0.9) * smoothstep(0.45, 0.7, an(vAw.xz * 0.9 + 7.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.095, 0.045) * (0.6 + 0.8 * big), moss * 0.55);
        float run = (1.0 - abs(vUp)) * smoothstep(0.5, 0.8, an(vec2((vAw.x + vAw.z) * 2.6, vAw.y * 0.3))); diffuseColor.rgb *= (1.0 - 0.2 * uWet) * (1.0 - 0.3 * run * uWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - 0.3 * uWet;');
  };
  m.customProgramCacheKey = () => 'koa-asset-2'; return m;
}

const q = new Quaternion(), q2 = new Quaternion(), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), one = new Vector3(), v = new Vector3();
export function matrixOf(s: Placed, out = new Matrix4()) {
  const y = footOf(s); q.setFromAxisAngle(Y, s.yaw); one.setScalar(s.scale);
  if (s.lying) { q.multiply(q2.setFromAxisAngle(X, Math.PI / 2 - 0.06)); return out.compose(v.set(0, -LYING.middle * s.scale, 0).applyQuaternion(q).add(new Vector3(s.x, y + LYING.thick * s.scale, s.z)), q, one); }
  if (s.lean) q.multiply(q2.setFromAxisAngle(Z, s.lean)); return out.compose(v.set(s.x, y, s.z), q, one);
}

/** A single copy that can be moved, hidden or animated by itself, for anything the player can use. Everything else goes through `AssetField`. */
export function single(id: AssetId, variant = 'whole'): Mesh | null { const a = loaded.get(id); if (!a) return null; const m = new Mesh(a.shapes.get(variant)![0], a.material); m.castShadow = m.receiveShadow = true; return m; }

/** `near`: pieces this close are always drawn, because their shadow may fall into view. `detail` moves every switch nearer or farther. */
export const FIELD = { near: 30, far: PHONE ? LITE.assets : 190, every: 0.12, sway: 0.08, detail: 1 };
const SHADED = (PHONE ? LITE.shadow : ATMOSPHERE.shadow.extent) * 1.5 + 6;
interface Copy { matrix: Matrix4; color: Color; ball: Sphere; lod: number[]; at: number }

/**
 * Draws every placed copy with one call per shape and detail level. Each copy picks its level by distance, and copies the camera
 * cannot see are left out. Switching has a little slack so nothing flickers at the edge.
 */
export class AssetField {
  readonly group = new Group(); private sets: { copies: Copy[]; meshes: InstancedMesh[]; all: number[]; cast: number[] }[] = []; private wait = 0; private seen = new Frustum(); private m = new Matrix4(); private from = new Vector3(1e9, 0, 0); private dir = new Vector3(); private last = new Vector3();
  constructor(level: LevelDef) {
    const kinds = new Map<string, Placed[]>(); for (const s of level.structures) if (s.kind === 'asset' && hasAsset(s.id)) { const k = `${s.id}/${s.variant ?? 'whole'}/${s.mirror ? 1 : 0}`; kinds.set(k, [...(kinds.get(k) ?? []), s]); }
    for (const [k, list] of kinds) {
      const [id, variant, flip] = k.split('/') as [AssetId, string, string], a = loaded.get(id)!, D = ASSETS[id], geos = a.shapes.get(variant)!.map((g) => (flip === '1' ? mirrored(g) : g));
      const meshes = geos.map((g) => { const im = new InstancedMesh(g, a.material, list.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.setColorAt(0, new Color(1, 1, 1)); this.group.add(im); return im; });
      const copies = list.map((s): Copy => { const matrix = matrixOf(s), S = shapeOf(s), t = s.tone ?? 1; return { matrix, color: new Color(t, t * (0.985 + 0.015 * t), t), ball: new Sphere(new Vector3(0, S.centre, 0).applyMatrix4(matrix), S.radius * s.scale), lod: [...D.lod, ...(geos.length > D.lod.length + 1 ? [D.lod[D.lod.length - 1] + 20] : [])].map((d) => d * s.scale), at: 0 }; });
      // The sun's shadow only covers the ground near the player: copies beyond it sit at the end of the list and are left out of that pass.
      const all = meshes.map(() => 0), cast = meshes.map(() => 0);
      meshes.forEach((im, i) => { const parts = lighten(im.geometry, false); im.onBeforeShadow = () => { im.count = cast[i]; if (parts) im.geometry.setDrawRange(...parts.shade); }; im.onBeforeRender = () => { im.count = all[i]; if (parts) im.geometry.setDrawRange(...parts.full); }; });
      this.sets.push({ copies, meshes, all, cast });
    }
  }
  /** Lighter meshes sooner on weaker settings. */
  setDetail(k: number) { FIELD.detail = k; this.wait = 0; this.from.setX(1e9); }
  update(cam: Camera, dt: number) {
    cam.getWorldDirection(this.dir); this.wait -= dt; const p = cam.position;
    if (this.wait > 0 && this.last.dot(this.dir) > 0.995 && this.from.distanceToSquared(p) < 1) return; this.wait = FIELD.every; this.from.copy(p); this.last.copy(this.dir);
    cam.updateMatrixWorld(); this.seen.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const pl of this.seen.planes) pl.constant += 2; // a little early, so a fast turn never shows a gap
    for (const { copies, meshes, all: n, cast } of this.sets) {
      n.fill(0); cast.fill(0);
      for (const inside of [true, false]) for (const c of copies) {
        const d = c.ball.center.distanceTo(p) - c.ball.radius * 0.5; if ((d < SHADED) !== inside) continue; if (d > FIELD.far || (d > FIELD.near && !this.seen.intersectsSphere(c.ball))) continue;
        let l = 0; while (l < c.lod.length && l < meshes.length - 1 && d > c.lod[l] * FIELD.detail * (c.at > l ? 1 - FIELD.sway : 1 + FIELD.sway)) l++; c.at = l;
        meshes[l].setMatrixAt(n[l], c.matrix); meshes[l].setColorAt(n[l]++, c.color); if (inside) cast[l]++;
      }
      meshes.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    }
  }
  dispose() { for (const s of this.sets) s.meshes.forEach((m) => m.dispose()); this.group.removeFromParent(); }
}

/** What the older kit builds when an asset's file is not there. */
export function standIns(s: Placed): StructureOf<'arch' | 'wall' | 'pillar' | 'rubble' | 'house' | 'block' | 'brazier' | 'banner' | 'stele'>[] {
  const k = s.scale, at = { x: s.x, z: s.z, yaw: s.yaw };
  if (s.lying) return [{ kind: 'rubble', x: s.x, z: s.z, r: k }];
  switch (ASSETS[s.id].standIn) {
    case 'arch': return [{ kind: 'arch', ...at, span: 3.3 * k, pier: 2.4 * k, h: 8 * k, thick: 1.8 * k, ruin: 0.25 }];
    case 'wall': return [{ kind: 'wall', ...at, len: (s.variant === 'half' ? 3.6 : 6) * k, h: 3.3 * k, thick: 0.9 * k, ruin: 0.5, y: footOf(s) }];
    case 'pillar': return [{ kind: 'pillar', x: s.x, z: s.z, r: 0.52 * k, h: 5 * k, broken: s.variant === 'stump' }];
    case 'house': return [{ kind: 'house', ...at, r: 2.1 * k, h: 2.5 * k, ruin: 0.3, roof: 'none' }];
    case 'steps': { const y = footOf(s); return [0, 1, 2, 3, 4].map((i) => { const d = (1.05 - i * 0.48) * k, h = (i + 1) * 0.296 * k; return { kind: 'block', x: s.x + Math.sin(s.yaw) * d, z: s.z + Math.cos(s.yaw) * d, y: y + h / 2, w: 3 * k, h, d: 0.5 * k, yaw: s.yaw }; }); }
    case 'brazier': return [{ kind: 'brazier', x: s.x, z: s.z, lit: !s.cold }];
    case 'banner': return [{ kind: 'banner', ...at, h: 3.4 * k }];
    case 'rubble': return [{ kind: 'rubble', x: s.x, z: s.z, r: 0.7 * k }];
    case 'stele': return [{ kind: 'stele', ...at, h: 1.3 * k, lean: 0 }];
  }
}
