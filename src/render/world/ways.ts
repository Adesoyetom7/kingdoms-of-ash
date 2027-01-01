import { BoxGeometry, CatmullRomCurve3, Group, IcosahedronGeometry, LatheGeometry, Mesh, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material } from 'three';
import type { Barrier, Interactable, LevelDef, Vec3 } from '../../level/types';
import { terrainHeight } from '../../level/terrain';
import { rng } from '../../sim/math';
import type { Simulation } from '../../sim/simulation';
import { createSeal } from '../effects/particles';
import { Batch, L } from './batch';
import { buildWard } from './kit';

/** Hangs by its far end until the rope goes, and lies across the gully afterwards. Origin at the hinge; the deck runs towards +Z. */
function bridgeMesh(b: Barrier, mat: Material) {
  const q = new Batch(1e6), r = rng(8), W = b.w, D = b.d!, n = Math.round(D / 0.42);
  for (const s of [-1, 1]) q.add(new BoxGeometry(0.24, 0.26, D), L.wood, { x: s * W * 0.36, y: -0.28, z: D / 2 }, 0.04);
  for (let i = 0; i < n; i++) q.add(new BoxGeometry(W * (0.94 + r() * 0.1), 0.09, D / n - 0.03), r() < 0.2 ? L.char : L.wood, { x: (r() - 0.5) * 0.12, y: -0.08, z: ((i + 0.5) / n) * D, yaw: (r() - 0.5) * 0.04 }, 0.03);
  for (const s of [-1, 1]) for (let i = 0; i <= 4; i++) { const z = 0.4 + (i / 4) * (D - 0.8); q.beam([s * W * 0.47, -0.2, z], [s * W * 0.47, 0.95, z], 0.06, L.wood, 0.045, 6); if (i < 4) { const z1 = 0.4 + ((i + 1) / 4) * (D - 0.8); q.beam([s * W * 0.47, 0.86, z], [s * W * 0.47, 0.8, (z + z1) / 2], 0.022, L.clothPale, 0.022, 4); q.beam([s * W * 0.47, 0.8, (z + z1) / 2], [s * W * 0.47, 0.86, z1], 0.022, L.clothPale, 0.022, 4); } }
  const m = new Mesh(q.build()[0], mat); m.castShadow = m.receiveShadow = true; return m;
}
const gourd = () => new LatheGeometry([[0, 0], [0.16, 0.03], [0.235, 0.16], [0.22, 0.3], [0.1, 0.44], [0.085, 0.53], [0.12, 0.62], [0.06, 0.7], [0, 0.72]].map(([x, y]) => new Vector2(x, y)), 16);

const basket = () => new LatheGeometry([[0, 0], [0.2, 0.01], [0.27, 0.12], [0.285, 0.26], [0.25, 0.4], [0.262, 0.43], [0.235, 0.43], [0.24, 0.3], [0.2, 0.1], [0, 0.08]].map(([x, y]) => new Vector2(x, y)), 18);
/** A hunter's or a soldier's store: a woven basket that stays, and what can be taken from it. */
function storeMesh(arrows: number, heals: number, mat: Material) {
  const q = new Batch(1e6), c = new Batch(1e6), r = rng(arrows * 7 + heals); q.add(basket(), { color: 0x8a6238, kind: 'earth', rough: 0.9 }); for (const y of [0.1, 0.24, 0.42]) q.add(new TorusGeometry(y > 0.4 ? 0.25 : y > 0.2 ? 0.286 : 0.262, 0.014, 5, 20).rotateX(Math.PI / 2), { color: 0x4e3220, kind: 'earth' }, { y });
  for (let i = 0; i < Math.min(arrows, 9); i++) { const a = i * 2.4, lean = 0.05 + r() * 0.1, x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12, h = 0.82 + r() * 0.12, tx = x + Math.sin(a) * lean * 1.6, tz = z + Math.cos(a) * lean * 1.6; c.beam([x, 0.1, z], [tx, h, tz], 0.011, L.wood, 0.011, 5); c.add(new BoxGeometry(0.06, 0.16, 0.006), i % 3 ? L.clothPale : L.cloth, { x: tx, y: h - 0.1, z: tz, yaw: a }, 0.01); c.add(new BoxGeometry(0.006, 0.16, 0.06), i % 3 ? L.clothPale : L.cloth, { x: tx, y: h - 0.1, z: tz, yaw: a }, 0.01); }
  for (let i = 0; i < heals; i++) c.add(gourd(), { color: 0xb5793a, kind: 'earth', rough: 0.6 }, { x: 0.42 + i * 0.16, z: 0.12 - i * 0.34, s: [0.55, 0.55, 0.55] });
  const mesh = (b: Batch) => { const m = new Mesh(b.build()[0], mat); m.castShadow = m.receiveShadow = true; return m; }; return { stays: mesh(q), goes: mesh(c) };
}

interface Way { b: Barrier; group: Group; update(t: number, dt: number, since: number | undefined): void }
/** Everything that is in the way until it is not, everything that waits for an arrow, and the stones Ade throws. Reads the simulation; decides nothing. */
export class Ways {
  readonly group = new Group(); private ways: Way[] = []; private seals: { arena: string; s: ReturnType<typeof createSeal> }[] = []; private hung: { id: string; o: Group }[] = []; private stores: { i: Interactable; goes: Mesh }[] = []; private stone: Mesh; private flight: { from: Vec3; at: Vec3; t: number; time: number } | null = null;
  constructor(level: LevelDef, mat: Material) {
    for (const b of level.barriers) this.ways.push(this.make(b, mat));
    for (const a of level.arenas) for (const q of a.seals) { const s = createSeal(q.half * 2 + 3, 6.5); s.mesh.position.set(q.x, terrainHeight(q.x, q.z) + 3.1, q.z); this.group.add(s.mesh); this.seals.push({ arena: a.id, s }); }
    for (const t of level.targets) {
      const o = new Group(), q = new Batch(1e6); o.position.set(t.x, t.y, t.z);
      if (t.look === 'gourd') { q.add(gourd(), { color: 0xa9773d, kind: 'earth', rough: 0.6 }, { y: -0.42, s: [1.35, 1.25, 1.35] }); q.add(new TorusGeometry(0.285, 0.028, 5, 18).rotateX(Math.PI / 2), { color: 0xd9cdb4, kind: 'earth' }, { y: -0.2 }); q.beam([0, 0.42, 0], [0, 0.95, 0], 0.014, L.clothPale, 0.014, 4); }
      else { q.add(new TorusGeometry(0.2, 0.075, 7, 16), L.clothPale, { rx: 0.2 }); for (let i = 0; i < 5; i++) q.add(new TorusGeometry(0.16, 0.05, 6, 14).rotateX(Math.PI / 2), L.clothPale, { y: -0.22 - i * 0.075 }); q.add(new BoxGeometry(0.34, 0.62, 0.04), L.cloth, { y: -0.95, z: 0.05 }, 0.05); }
      const m = new Mesh(q.build()[0], mat); m.castShadow = true; o.add(m); this.group.add(o); this.hung.push({ id: t.id, o });
    }
    for (const i of level.interactables) if (i.kind === 'supply') { const o = new Group(), s = storeMesh(i.arrows ?? 0, i.heals ?? 0, mat); o.position.set(i.x, i.y ?? terrainHeight(i.x, i.z), i.z); o.rotation.y = i.yaw ?? i.x; o.add(s.stays, s.goes); this.group.add(o); this.stores.push({ i, goes: s.goes }); }
    this.stone = new Mesh(new IcosahedronGeometry(0.06, 0), mat); { const q = new Batch(1e6); q.add(new IcosahedronGeometry(0.06, 0), L.stone); this.stone.geometry = q.build()[0]; } this.stone.visible = false; this.group.add(this.stone);
  }

  private make(b: Barrier, mat: Material): Way {
    const group = new Group(); this.group.add(group);
    if (b.look === 'ash') { const s = createSeal(b.w + 2, b.h + 1); s.mesh.position.set(b.x, b.y + b.h / 2, b.z); group.add(s.mesh); return { b, group, update: (t, dt, since) => s.update(t, dt, since === undefined) }; }
    if (b.look === 'thorns') {
      const m = new Mesh(buildWard(b.w, b.h), mat), s = createSeal(b.w + 1, b.h + 0.8); m.castShadow = true; m.position.set(b.x, b.y - 0.05, b.z); s.mesh.position.set(b.x, b.y + b.h / 2, b.z); group.add(m, s.mesh);
      return { b, group, update: (t, dt, since) => { s.update(t, dt, since === undefined); m.scale.y = since === undefined ? 1 : Math.max(0.01, 1 - since * 0.8); m.visible = m.scale.y > 0.02; } };
    }
    const deck = bridgeMesh(b, mat), hinge = new Group(); hinge.position.set(b.x, b.y, b.z - b.d! / 2); hinge.add(deck); group.add(hinge); const z1 = b.z - b.d! / 2 - 0.1, ropes: Mesh[] = [];
    for (const s of [-1, 1]) { const q = new Batch(1e6), c = new CatmullRomCurve3([new Vector3(b.x + s * 1.5, b.y + 12.2, b.z - b.d! / 2 + 3.2), new Vector3(b.x + s * 2, b.y + 9.6, z1 - 0.3), new Vector3(b.x + s * 2.6, b.y + 4.6, z1 - 0.4)]); q.add(new TubeGeometry(c, 10, 0.03, 5), L.clothPale); const m = new Mesh(q.build()[0], mat); ropes.push(m); group.add(m); }
    // Held nearly upright; then it swings down, bangs, and settles.
    const UP = -1.34; return { b, group, update: (_, __, since) => { const t = since ?? -1; let a = UP; if (t >= 0) { const fall = Math.min(1, t / 0.95); a = UP * (1 - fall * fall); if (t > 0.95) a = -0.07 * Math.exp(-(t - 0.95) * 4) * Math.abs(Math.sin((t - 0.95) * 9)); } hinge.rotation.x = a; for (const r of ropes) r.visible = t < 0; } };
  }

  throwStone(from: Vec3, at: Vec3, time: number) { this.flight = { from: { ...from }, at: { ...at }, t: 0, time }; }
  update(sim: Simulation, t: number, dt: number) {
    const P = sim.progress, z = sim.hero.pos.z;
    for (const w of this.ways) { w.group.visible = Math.abs(w.b.z - z) < 120; if (w.group.visible) w.update(t, dt, P.opened.has(w.b.id) ? P.opening.get(w.b.id) ?? 99 : undefined); }
    for (const q of this.seals) q.s.update(t, dt, P.sealed?.id === q.arena);
    for (const h of this.hung) { h.o.visible = !P.shot.has(h.id); h.o.rotation.z = 0.05 * Math.sin(t * 1.3 + h.o.position.x); h.o.rotation.x = 0.04 * Math.sin(t * 1.7 + h.o.position.z); }
    for (const s of this.stores) { s.goes.parent!.visible = Math.abs(s.i.z - z) < 70; s.goes.visible = P.left(s.i); }
    const f = this.flight; this.stone.visible = !!f; if (f) { f.t += dt; const k = Math.min(1, f.t / f.time); this.stone.position.set(f.from.x + (f.at.x - f.from.x) * k, f.from.y + (f.at.y - f.from.y) * k + 1.6 * Math.sin(k * Math.PI), f.from.z + (f.at.z - f.from.z) * k); this.stone.rotation.set(f.t * 9, f.t * 6, 0); if (k >= 1) this.flight = null; }
  }
}
