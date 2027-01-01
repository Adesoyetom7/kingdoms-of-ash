import { NAV } from '../config/tuning';
import type { Vec3 } from '../level/types';
import type { Physics } from './physics';

const N = 4096, key = (x: number, z: number) => (x + N / 2) * N + (z + N / 2), C = NAV.cell;
const AROUND: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

/**
 * Finds a way round walls, carts and pillars. There is nothing to build or bake: the level's own collision is asked about
 * each half metre the first time anyone needs it, and the answer is kept. Walls that move are asked again after `forget`.
 */
export class Nav {
  /** Ground height of each known cell, or null where nobody can stand. */
  private cells = new Map<number, number | null>();
  constructor(private physics: Physics) { physics.moved = () => this.forget(); }
  forget() { this.cells.clear(); }

  private ground(x: number, z: number, near: number): number | null {
    const k = key(x, z), known = this.cells.get(k); if (known !== undefined) return known;
    const p = { x: x * C, y: near + 1.3, z: z * C }, y = this.physics.groundBelow(p, 3); const ok = y !== null && this.physics.roomFor({ x: p.x, y, z: p.z }, 0.34) ? y : null;
    this.cells.set(k, ok); return ok;
  }

  /** Corners to walk through, ending at `to`. Empty when the way is straight, null when there is none within reach of the search. */
  path(from: Vec3, to: Vec3, r: number, most: number = NAV.nodes): Vec3[] | null {
    if (this.physics.clearWalk(from, to, r)) return [];
    // At the foot of a wall the nearest cell may belong to the floor above it, so a start must lie at the height he stands at.
    const cell = (p: Vec3) => { const x = Math.round(p.x / C), z = Math.round(p.z / C), fits = (i: number, j: number) => { const y = this.ground(i, j, p.y); return y !== null && Math.abs(y - p.y) < 0.8; }; if (fits(x, z)) return [x, z]; for (const [a, b] of AROUND) if (fits(x + a, z + b)) return [x + a, z + b]; return null; };
    const a = cell(from), b = cell(to); if (!a || !b) return null;
    const goal = key(b[0], b[1]), far = (x: number, z: number) => { const dx = Math.abs(x - b[0]), dz = Math.abs(z - b[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    interface Node { x: number; z: number; y: number; g: number; f: number; from: Node | null; done: boolean }
    const first: Node = { x: a[0], z: a[1], y: this.ground(a[0], a[1], from.y)!, g: 0, f: far(a[0], a[1]), from: null, done: false }, seen = new Map([[key(a[0], a[1]), first]]), open = [first];
    for (let n = 0; open.length && n < most; n++) {
      let i = 0; for (let j = 1; j < open.length; j++) if (open[j].f < open[i].f) i = j;
      const c = open[i]; open[i] = open[open.length - 1]; open.pop(); c.done = true;
      if (key(c.x, c.z) === goal) return this.pull(from, c, to, r);
      for (const [dx, dz, w] of AROUND) {
        const x = c.x + dx, z = c.z + dz, y = this.ground(x, z, c.y); if (y === null || Math.abs(y - c.y) > NAV.step) continue;
        if (dx && dz && (this.ground(c.x + dx, c.z, c.y) === null || this.ground(c.x, c.z + dz, c.y) === null)) continue;
        const k = key(x, z), g = c.g + w, o = seen.get(k); if (o && (o.done || o.g <= g)) continue;
        const f = g + far(x, z) * 1.05; if (o) { o.g = g; o.f = f; o.from = c; } else { const m = { x, z, y, g, f, from: c, done: false }; seen.set(k, m); open.push(m); }
      }
    }
    return null;
  }

  /** Drops every corner that can be walked past in a straight line. */
  private pull(from: Vec3, end: { x: number; z: number; y: number; from: unknown }, to: Vec3, r: number): Vec3[] {
    const all: Vec3[] = []; for (let n: typeof end | null = end; n; n = n.from as typeof end | null) all.unshift({ x: n.x * C, y: n.y, z: n.z * C });
    all.push(to); const out: Vec3[] = []; let at = from, i = 0;
    while (i < all.length) { let j = Math.min(all.length - 1, i + 14); while (j > i && !this.physics.clearWalk(at, all[j], r)) j--; out.push(all[j]); at = all[j]; i = j + 1; }
    return out;
  }
}
