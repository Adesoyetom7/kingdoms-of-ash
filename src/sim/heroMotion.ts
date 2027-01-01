import { FOE_ATTACKS } from '../config/ashbound';
import ashbound from '../config/ashboundBlade.json';
import { ATTACK_CLIPS as ADE } from '../config/heroMotion';
import blade from '../config/heroBlade.json';
import type { AttackDef } from '../config/attacks';

/** Every blow that has a real blade path, Ade's and the soldiers'. */
const ATTACK_CLIPS = { ...ADE, ...FOE_ATTACKS };
/** Where an attack is in its clip `t` seconds after it began. The strike in the clip and the strike in the rules always coincide. */
export function attackClipTime(id: string, a: Pick<AttackDef, 'windup' | 'active' | 'recovery'>, t: number): number {
  const c = ATTACK_CLIPS[id], end = a.windup + a.active;
  if (t < a.windup) {
    if (c.hold) { const snap = c.snap ?? 0.06, top = a.windup - snap; return t < top ? c.from + (c.hold - c.from) * (1 - (1 - t / top) ** 2) : c.hold + (c.hit - c.hold) * ((t - top) / snap) ** (c.snap ? 1.35 : 1); }
    // With a lead-in, this clip waits at its start until the other has played.
    const wait = c.lead ? Math.max(0, a.windup - c.lead.until) : 0;
    return c.from + (c.hit - c.from) * Math.max(0, (t - wait) / (a.windup - wait));
  }
  if (t < end) return c.hit + ((c.through - c.hit) * (t - a.windup)) / a.active;
  // Leave the strike at full speed and settle, rather than changing speed at a corner.
  const u = Math.min(1, (t - end) / Math.min(a.recovery, c.rest ?? Infinity));
  return c.through + (c.to - c.through) * (1 - (1 - u) ** 1.7);
}

interface Path { from: number; fps: number; /** Six numbers a frame: hilt end then tip of the edge, in the fighter's own space, metres. */ p: number[] }
const PATHS = { ...blade, ...ashbound } as unknown as Record<string, Path>;
export const hasBlade = (id: string) => id in PATHS;
/** The edge in the fighter's own space (x left, y up, z ahead) at a moment of a clip. */
export function bladeAt(id: string, clipTime: number, out: Float64Array) {
  const { from, fps, p } = PATHS[id], n = p.length / 6, f = Math.max(0, Math.min(n - 1.001, (clipTime - from) * fps)), i = Math.floor(f), w = f - i;
  for (let k = 0; k < 6; k++) out[k] = p[i * 6 + k] * (1 - w) + p[i * 6 + 6 + k] * w;
  return out;
}

/** The slow drift of the hips over a clip, without their sway. The controller owns this part, so it is taken out of what is drawn. */
export function rootPath(hip: ArrayLike<number>, frames: number, fps: number, loop: boolean): Float32Array {
  const out = new Float32Array(frames * 2), R = Math.round(0.28 * fps), s = 0.12 * fps;
  if (loop) { for (let f = 0; f < frames; f++) for (const [k, a] of [[0, 0], [1, 2]]) out[f * 2 + k] = hip[a] + ((hip[(frames - 1) * 3 + a] - hip[a]) * f) / (frames - 1); return out; }
  for (let f = 0; f < frames; f++) {
    let x = 0, z = 0, w = 0;
    for (let d = -R; d <= R; d++) { const g = Math.max(0, Math.min(frames - 1, f + d)), k = Math.exp(-(d * d) / (2 * s * s)); x += hip[g * 3] * k; z += hip[g * 3 + 2] * k; w += k; }
    out[f * 2] = x / w; out[f * 2 + 1] = z / w;
  }
  return out;
}
