import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3, type Matrix4 } from 'three';
import type { ClothSpec } from './outfits';
import { clothImage } from './glb/model';
import { characterMaterial, clothTexture, type CharacterUniforms } from './material';

const a = new Vector3(), b = new Vector3(), n = new Vector3();
export interface BodySphere { x: number; y: number; z: number; r: number }

/** Verlet cloth in world space. Capes and wraps are most of what sells weight, and this costs almost nothing. */
export class Cloth {
  readonly mesh: Mesh;
  private p: Float32Array; private q: Float32Array;
  private geo = new BufferGeometry();
  private settled = false;
  constructor(private spec: ClothSpec, u: CharacterUniforms, private scale: number) {
    const { cols, rows } = spec, count = cols * rows;
    this.p = new Float32Array(count * 3); this.q = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2), idx: number[] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      uv.set([i / (cols - 1), 1 - j / (rows - 1)], (j * cols + i) * 2);
      if (i < cols - 1 && j < rows - 1) { const v = j * cols + i; idx.push(v, v + cols, v + 1, v + 1, v + cols, v + cols + 1); }
    }
    const pos = new BufferAttribute(this.p, 3); pos.setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', pos); this.geo.setAttribute('uv', new BufferAttribute(uv, 2)); this.geo.setIndex(idx);
    this.mesh = new Mesh(this.geo, characterMaterial(u, spec.texture ? clothImage(spec.texture) : clothTexture(spec.pattern ?? 'tatter')));
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }

  reset() { this.settled = false; }

  update(bone: Matrix4, dt: number, wind: Vector3, body: BodySphere[], floor: number) {
    const { cols, rows, left, right, length, flare, out } = this.spec, { p, q } = this;
    a.set(...left).applyMatrix4(bone); b.set(...right).applyMatrix4(bone);
    n.set(...out).transformDirection(bone);
    const seg = (length * this.scale) / (rows - 1), top = a.distanceTo(b) / (cols - 1);
    const pin = (i: number) => {
      const t = i / (cols - 1), bow = Math.sin(t * Math.PI) * 0.03 * this.scale;
      p[i * 3] = a.x + (b.x - a.x) * t + n.x * bow; p[i * 3 + 1] = a.y + (b.y - a.y) * t; p[i * 3 + 2] = a.z + (b.z - a.z) * t + n.z * bow;
    };
    for (let i = 0; i < cols; i++) pin(i);
    // Teleports (respawn, first frame) would tear the cloth, so lay it out again.
    if (!this.settled || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.5) {
      for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) { const v = (j * cols + i) * 3; p[v] = p[i * 3] + n.x * 0.04 * j; p[v + 1] = p[i * 3 + 1] - seg * j; p[v + 2] = p[i * 3 + 2] + n.z * 0.04 * j; }
      q.set(p); this.settled = true;
    }
    q.set(p.subarray(0, cols * 3));
    const h = Math.min(dt, 1 / 40);
    if (h > 1e-4) {
      const drag = Math.pow(0.12, h);
      for (let v = cols; v < cols * rows; v++) {
        const o = v * 3, gust = 0.6 + 0.4 * Math.sin(wind.y + p[o] * 2.1 + p[o + 1] * 3);
        for (let c = 0; c < 3; c++) {
          const cur = p[o + c], vel = (cur - q[o + c]) * drag;
          q[o + c] = cur;
          p[o + c] = cur + Math.max(-0.2, Math.min(0.2, vel)) + (c === 1 ? -13 : (c === 0 ? wind.x : wind.z) * gust) * h * h;
        }
      }
    }
    const tie = (i: number, j: number, rest: number, stiff: number) => {
      const o = i * 3, r = j * 3, dx = p[r] - p[o], dy = p[r + 1] - p[o + 1], dz = p[r + 2] - p[o + 2], d = Math.hypot(dx, dy, dz) || 1e-5;
      const f = ((d - rest) / d) * stiff, wi = i < cols ? 0 : j < cols ? 1 : 0.5, wj = j < cols ? 0 : i < cols ? 1 : 0.5;
      p[o] += dx * f * wi; p[o + 1] += dy * f * wi; p[o + 2] += dz * f * wi; p[r] -= dx * f * wj; p[r + 1] -= dy * f * wj; p[r + 2] -= dz * f * wj;
    };
    for (let it = 0; it < 5; it++) {
      for (let j = 1; j < rows; j++) {
        const w = top * (1 + ((flare - 1) * j) / (rows - 1));
        for (let i = 0; i < cols; i++) {
          const v = j * cols + i;
          tie(v - cols, v, seg, 1);
          if (i) tie(v - 1, v, w, 0.8);
          if (j > 1) tie(v - cols * 2, v, seg * 2, 0.12);
        }
      }
      for (let v = cols; v < cols * rows; v++) {
        const o = v * 3;
        for (const s of body) {
          const dx = p[o] - s.x, dy = p[o + 1] - s.y, dz = p[o + 2] - s.z, d = Math.hypot(dx, dy, dz);
          if (d >= s.r || d < 1e-5) continue;
          // Push toward the side the cloth belongs on, so a fast turn cannot trap it inside the body.
          const f = (s.r - d) / d;
          p[o] += dx * f * 0.6 + n.x * (s.r - d) * 0.5; p[o + 1] += dy * f * 0.6; p[o + 2] += dz * f * 0.6 + n.z * (s.r - d) * 0.5;
        }
        if (p[o + 1] < floor + 0.03) p[o + 1] = floor + 0.03;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
  dispose() { this.geo.dispose(); (this.mesh.material as { dispose(): void }).dispose(); }
}
