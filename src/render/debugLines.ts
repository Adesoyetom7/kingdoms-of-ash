import { ARSENAL } from '../config/arsenal';
import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from 'three';
import { WEAPONS } from '../config/weapons';
import { attackClipTime, bladeAt, hasBlade } from '../sim/heroMotion';
import type { Simulation } from '../sim/simulation';
import { dist2D } from '../sim/math';
import type { Actor } from '../sim/types';
import type { ActorView } from './character/view';

const MAX = 900, e = new Float64Array(6);
/**
 * Draws what the rules see over what the eye sees: the blade as drawn (white), the blade the hit test uses during a blow
 * (red while it can cut, amber before and after), and the body each fighter presents to it (blue).
 */
export class DebugLines {
  readonly lines: LineSegments; private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 3); private n = 0; private c = new Color();
  constructor() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.pos, 3)); g.setAttribute('color', new BufferAttribute(this.col, 3));
    this.lines = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false, fog: false })); this.lines.frustumCulled = false; this.lines.renderOrder = 20; this.lines.visible = false;
  }
  private line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: number) { if (this.n + 2 > MAX) return; this.c.set(color); for (const [x, y, z] of [[ax, ay, az], [bx, by, bz]]) { this.pos.set([x, y, z], this.n * 3); this.col.set([this.c.r, this.c.g, this.c.b], this.n * 3); this.n++; } }
  private blade(h: Actor, view: ActorView, r: number) {
    const { base: b, tip: t } = view, s = h.state; this.line(b.x, b.y, b.z, t.x, t.y, t.z, 0xffffff); if (s.name !== 'attack' || !hasBlade(s.attack!.id)) return;
    const a = s.attack!, S = Math.sin(h.yaw), C = Math.cos(h.yaw); bladeAt(a.id, attackClipTime(a.id, a, s.t), e);
    const p = (o: number) => [h.pos.x + e[o] * C + e[o + 2] * S, h.pos.y + e[o + 1], h.pos.z - e[o] * S + e[o + 2] * C], u = p(0), w = p(3), L = Math.hypot(w[0] - u[0], w[1] - u[1], w[2] - u[2]) || 1, k = 1 + r / L;
    this.line(u[0], u[1], u[2], u[0] + (w[0] - u[0]) * k, u[1] + (w[1] - u[1]) * k, u[2] + (w[2] - u[2]) * k, s.t >= a.windup && s.t <= a.windup + a.active ? 0xff2020 : 0xffb020);
  }
  update(sim: Simulation, hero: ActorView, views?: Map<number, ActorView>) {
    this.n = 0; const h = sim.hero;
    for (const o of sim.actors) { const w = o === h ? hero : views?.get(o.id); if (w && (o === h || (o.brain!.def.blade && dist2D(o.pos, h.pos) < 12))) this.blade(o, w, (o.brain ? WEAPONS[o.brain.def.blade!] : ARSENAL[sim.player.weapon].cut).reach); }
    for (const a of sim.actors) { if (Math.hypot(a.pos.x - h.pos.x, a.pos.z - h.pos.z) > 12) continue; const r = a.radius, K = 12;
      for (const y of [a.pos.y + 0.02, a.pos.y + a.height]) for (let i = 0; i < K; i++) { const p = (i / K) * 6.2832, q = ((i + 1) / K) * 6.2832; this.line(a.pos.x + Math.cos(p) * r, y, a.pos.z + Math.sin(p) * r, a.pos.x + Math.cos(q) * r, y, a.pos.z + Math.sin(q) * r, 0x50a0ff); }
      for (const [x, z] of [[r, 0], [-r, 0], [0, r], [0, -r]]) this.line(a.pos.x + x, a.pos.y, a.pos.z + z, a.pos.x + x, a.pos.y + a.height, a.pos.z + z, 0x50a0ff); }
    const g = this.lines.geometry; g.setDrawRange(0, this.n); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  }
}
