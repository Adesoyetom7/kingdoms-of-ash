import type { SimEvent } from '../sim/types';

/**
 * How hard every contact lands on the eye and the ear. Hit-stop and slow motion are not here: attacks carry their own
 * hit-stop (attacks.ts) and TIME (tuning.ts) holds the slow motion, because those change the fight itself.
 */
export interface Impact {
  /** Camera tremble, 0 to 1. It never adds up past the strongest one running. */
  shake: number;
  /** Metres the camera is carried along the blow, and degrees it tightens (positive) or widens (negative) for a moment. */
  push?: number; zoom?: number;
  /** Metal sparks: how many, and their top speed. They fly along the cut. */
  sparks?: number; speed?: number;
  /** Grey dust and torn cloth thrown from the body; dust and stone chips kicked up from the ground. */
  dust?: number; debris?: number;
  /** Size of the flash at the point of contact, and how brightly the struck body lights up. */
  flare?: number; flash?: number;
  /** How far the struck body rattles, and how hard its torso is thrown back. */
  rattle?: number; jolt?: number;
}
export const IMPACT = {
  light:        { shake: 0.16, push: 0.035, sparks: 14, speed: 6, dust: 6, flash: 0.16, rattle: 0.03, jolt: 0.7 },
  heavy:        { shake: 0.42, push: 0.1, zoom: 1.6, sparks: 30, speed: 10, dust: 12, debris: 8, flare: 0.55, flash: 0.32, rattle: 0.07, jolt: 1.15 },
  answer:       { shake: 0.5, push: 0.12, zoom: 2.6, sparks: 44, speed: 12, dust: 14, debris: 8, flare: 0.7, flash: 0.42, rattle: 0.08, jolt: 1.3 },
  judgment:     { shake: 0.75, push: 0.16, zoom: 3.4, sparks: 70, speed: 14, dust: 22, debris: 26, flare: 0.9, flash: 0.55, rattle: 0.1, jolt: 1.6 },
  wrath:        { shake: 0.8, push: 0.18, zoom: 4, sparks: 64, speed: 12, dust: 20, debris: 16, flare: 0.7, flash: 0.4, rattle: 0.1, jolt: 1.6 },
  /** A fist or a foot: no steel, so no sparks. Weight, dust and a shudder instead. */
  fist:         { shake: 0.13, push: 0.03, dust: 9, flash: 0.08, rattle: 0.035, jolt: 0.75 },
  fistHard:     { shake: 0.34, push: 0.09, zoom: 1.4, dust: 18, debris: 3, flash: 0.14, rattle: 0.07, jolt: 1.25 },
  arrow:        { shake: 0.06, sparks: 5, speed: 5, dust: 7, flash: 0.1, rattle: 0.025, jolt: 0.8 },
  arrowHead:    { shake: 0.14, zoom: 1.2, sparks: 12, speed: 7, dust: 10, flash: 0.2, rattle: 0.05, jolt: 1.2 },
  /** Taken from behind: close, quick and quiet. */
  takedown:     { shake: 0.24, push: 0.05, zoom: 2.2, dust: 10, flash: 0.1, jolt: 0.9 },
  hurt:         { shake: 0.42, push: 0.1, sparks: 8, speed: 5, dust: 6, flash: 0.26, rattle: 0.035, jolt: 0.7 },
  hurtHeavy:    { shake: 0.8, push: 0.16, zoom: -2, sparks: 14, speed: 7, dust: 12, debris: 10, flash: 0.5, rattle: 0.07, jolt: 1.1 },
  block:        { shake: 0.28, push: 0.05, sparks: 18, speed: 7, flare: 0.6, jolt: 0.5 },
  /** Ade's blade stopped by a soldier's shield: it rings, and it plainly did not cut. */
  shield:       { shake: 0.24, push: 0.04, sparks: 26, speed: 8, dust: 4, flare: 0.55, rattle: 0.035, jolt: 0.55 },
  parry:        { shake: 0.46, push: 0.05, zoom: 3, sparks: 80, speed: 14, flare: 1.05, jolt: 0.6 },
  guardBreak:   { shake: 0.7, push: 0.12, zoom: -3, sparks: 30, speed: 8, flare: 1, jolt: 1.2 },
  postureBreak: { shake: 0.55, zoom: 2.4, sparks: 56, speed: 10, debris: 14, flare: 1.1, flash: 0.6 },
  execute:      { shake: 0.72, zoom: 3, sparks: 90, speed: 9, dust: 24, debris: 12, flare: 1.2, flash: 0.8, rattle: 0.08 },
  finalBlow:    { shake: 1, zoom: 5, sparks: 200, speed: 13, dust: 60, debris: 40, flare: 1.7, flash: 0.8, rattle: 0.08 },
  shock:        { shake: 0.75, debris: 46 },
  land:         { shake: 0.12, dust: 8 },
} satisfies Record<string, Impact>;
export type ImpactId = keyof typeof IMPACT;

const ANSWERS = ['riposte', 'counter'];
/** Which entry an ordinary hit belongs to. */
export const hitImpact = (e: Extract<SimEvent, { type: 'hit' }>, onPlayer: boolean): ImpactId =>
  onPlayer ? (e.heavy ? 'hurtHeavy' : 'hurt') : e.attack === 'arrow' ? (e.heavy ? 'arrowHead' : 'arrow') : /^(punch|kick)/.test(e.attack) ? (e.heavy ? 'fistHard' : 'fist') : e.attack === 'judgment' ? 'judgment' : e.attack === 'wrath' ? 'wrath' : ANSWERS.includes(e.attack) ? 'answer' : e.heavy ? 'heavy' : 'light';

/** What the awakened blade adds to each of its cuts: slow motes of gold, and for a heavy one a ring where it landed. */
export const BLESSED_HIT = { motes: [9, 22], ring: 2.1 } as const;

/** What the player notices while a perfect dodge bends time, beyond the enemies slowing. */
export const BEND_LOOK = {
  /** Degrees the view tightens, and metres it draws nearer. */
  zoom: 4, near: 0.25,
  /** The world's own sounds and the drums fall to this volume and lose everything above this pitch (Hz). Ade's sounds stay clear. */
  volume: 0.45, pitch: 480,
} as const;
/** Ordinary cuts leave a pale streak. Powerful ones leave the ancestors' gold. */
export const TRAILS = {
  steel: [0.5, 0.46, 0.38], gold: [1.15, 0.62, 0.15], awake: [1.5, 0.86, 0.26], enemy: [1.7, 0.72, 0.32], perilous: [3.4, 0.35, 0.15],
  /** Seconds a streak lasts. */
  fade: { steel: 0.13, gold: 0.24, awake: 0.2, awakeHeavy: 0.34 },
} as const;
