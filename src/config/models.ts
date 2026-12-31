import type { Kind } from '../render/character/clips';
import type { ClothSpec } from '../render/character/outfits';

/**
 * Which files make up each character. To replace one with an outside model, put its GLB in public/models and change
 * `url` here: any humanoid with recognisable bone names works (see render/character/glb/boneMap.ts), in any rest pose
 * and at any scale. Nothing in the gameplay code knows or cares which model is showing.
 */
export interface ModelSpec {
  url: string;
  /** Standing height in metres before the enemy's own scale is applied. */
  height: number;
  /** Held in the right hand by its own origin, +Z toward the tip. `blade` is where the edge starts and ends, for trails. */
  weapon: { url: string; blade: [number, number]; at?: [number, number, number] };
  offhand?: { url: string; at?: [number, number, number]; turn?: [number, number, number] };
  /** Simulated cloth panels, hung from a bone. Positions are metres from that bone in a character standing at rest. */
  cloth: ClothSpec[];
  /** Brightness of the ember light in cracked skin or the ancestral vein in a blade. */
  glow: number; bladeGlow?: number;
  /** Radii that keep cloth off the body, relative to the default build. */
  bulk?: number;
}

const HEM: [number, number, number] = [0, 0, 1];
/** How far the belt stands from the spine every 30 degrees, front to back, measured on the model. */
const WAIST = [0.147, 0.155, 0.167, 0.147, 0.108, 0.072, 0.058], BELT = 0.034;
const at = (deg: number, y: number, k: number): [number, number, number] => {
  const a = Math.abs(((deg + 540) % 360) - 180) / 30, i = Math.min(5, Math.floor(a)), r = (WAIST[i] + (WAIST[i + 1] - WAIST[i]) * (a - i) + BELT) * k;
  return [Math.sin((deg * Math.PI) / 180) * r, y, Math.cos((deg * Math.PI) / 180) * r];
};
const out = (deg: number): [number, number, number] => [Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180)];
/** A panel around the waist between two angles. 0 is the front, +90 the character's left. */
const panel = (from: number, to: number, y: number, length: number, tex: string, o: Partial<ClothSpec> = {}, r = 1): ClothSpec => ({ bone: 'hips', left: at(to, y, r), right: at(from, y, r), length, flare: 1.35, cols: 4, rows: 8, texture: tex, out: out((from + to) / 2), ...o });

export const MODELS: Partial<Record<Kind, ModelSpec>> = {
  ade: {
    url: 'models/ade.glb', height: 1.813, glow: 0, bladeGlow: 0.9,
    weapon: { url: 'models/ade-oathkeeper.glb', blade: [0.2, 0.97] },
    cloth: [
      panel(-24, 24, 0.115, 0.66, 'models/ade-cloth-tabard.webp', { flare: 1.12, cols: 5, rows: 9, out: HEM }, 1.06),
      panel(142, 184, 0.115, 0.68, 'models/ade-cloth-tail.webp', { flare: 1.3, cols: 5, rows: 9, out: [0, 0, -1] }, 1.12), panel(188, 222, 0.085, 0.68, 'models/ade-cloth-tail.webp', { flare: 1.25, rows: 9, out: [0, 0, -1] }, 1.1),
      panel(26, 74, 0.075, 0.42, 'models/ade-cloth-side.webp', { rows: 6 }), panel(-74, -26, 0.075, 0.46, 'models/ade-cloth-side.webp', { rows: 6 }),
      panel(68, 112, 0.07, 0.62, 'models/ade-cloth-side.webp', { cols: 5 }, 1.02), panel(-112, -68, 0.07, 0.6, 'models/ade-cloth-side.webp', { cols: 5 }, 1.02),
      panel(108, 152, 0.07, 0.62, 'models/ade-cloth-side.webp', { cols: 5 }), panel(-150, -108, 0.07, 0.56, 'models/ade-cloth-side.webp', { cols: 5 }),
      panel(74, 96, 0.08, 0.72, 'models/ade-cloth-strip.webp', { cols: 3 }, 0.96), panel(-96, -74, 0.08, 0.74, 'models/ade-cloth-strip.webp', { cols: 3 }, 0.96),
    ],
  },
  soldier: {
    url: 'models/soldier.glb', height: 1.8, glow: 0.9, weapon: { url: 'models/soldier-spear.glb', blade: [0.7, 1.12] },
    cloth: [
      panel(-20, 20, 0.105, 0.62, 'models/soldier-cloth-front.webp', { flare: 1.15, out: HEM }, 1.08), panel(158, 202, 0.105, 0.6, 'models/soldier-cloth-front.webp', { flare: 1.25, out: [0, 0, -1] }, 1.08),
      panel(22, 88, 0.06, 0.46, 'models/soldier-cloth-side.webp', { rows: 6 }), panel(-88, -22, 0.06, 0.46, 'models/soldier-cloth-side.webp', { rows: 6 }), panel(92, 156, 0.06, 0.5, 'models/soldier-cloth-side.webp', { rows: 6 }), panel(-156, -92, 0.06, 0.5, 'models/soldier-cloth-side.webp', { rows: 6 }),
    ],
  },
  brute: {
    url: 'models/brute.glb', height: 1.84, glow: 1.0, bulk: 1.35, weapon: { url: 'models/brute-claws.glb', blade: [0.05, 0.6] },
    cloth: [
      panel(-24, 24, 0.09, 0.66, 'models/brute-cloth-front.webp', { flare: 1.15, cols: 5, out: HEM }, 1.12), panel(154, 206, 0.09, 0.6, 'models/brute-cloth-front.webp', { flare: 1.2, cols: 5, out: [0, 0, -1] }, 1.12),
      panel(24, 88, 0.05, 0.42, 'models/brute-cloth-side.webp', { rows: 6 }, 1.1), panel(-88, -24, 0.05, 0.46, 'models/brute-cloth-side.webp', { rows: 6 }, 1.1), panel(92, 152, 0.05, 0.44, 'models/brute-cloth-side.webp', { rows: 6 }, 1.1), panel(-152, -92, 0.05, 0.4, 'models/brute-cloth-side.webp', { rows: 6 }, 1.1),
    ],
  },
  guardian: {
    url: 'models/guardian.glb', height: 1.8, glow: 0.8, weapon: { url: 'models/guardian-spear.glb', blade: [0.6, 1.02] }, offhand: { url: 'models/guardian-shield.glb' },
    cloth: [
      panel(-20, 20, 0.105, 0.72, 'models/guardian-cloth-front.webp', { flare: 1.15, rows: 9, out: HEM }, 1.1), panel(150, 210, 0.1, 0.82, 'models/guardian-cloth-front.webp', { flare: 1.4, cols: 5, rows: 9, out: [0, 0, -1] }, 1.12),
      panel(22, 88, 0.06, 0.66, 'models/guardian-cloth-side.webp', { cols: 5 }), panel(-88, -22, 0.06, 0.66, 'models/guardian-cloth-side.webp', { cols: 5 }), panel(92, 148, 0.06, 0.76, 'models/guardian-cloth-side.webp', { cols: 5 }), panel(-148, -92, 0.06, 0.76, 'models/guardian-cloth-side.webp', { cols: 5 }),
    ],
  },
};
