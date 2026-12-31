import type { Kind } from '../render/character/clips';

/**
 * Outside animations, from Mixamo, Quaternius or a motion-capture session. Every slot left empty uses the built-in
 * motion, so clips can be added one at a time and compared.
 *
 * 1. Put the file in public/animations (FBX or GLB, with or without a skin).
 * 2. Name it in a slot below. `clip` picks one animation when a file holds several.
 * 3. For attacks, set `hit` to the second in the clip when the blade should land. The clip is then stretched to the
 *    gameplay timing in attacks.ts, so windup, damage and recovery stay exactly as tuned whatever the clip's length.
 *
 * Mixamo and Quaternius files may not all be republished as raw files. Check a pack's licence before committing it here:
 * public/animations/private is ignored by git for that reason.
 */
export interface ClipSlot {
  file: string; clip?: string;
  /** Trim, in seconds of the source clip. */
  from?: number; to?: number;
  hit?: number;
  /** Metres per second the clip was performed at. Worked out from the clip when it travels; needed for in-place cycles. */
  pace?: number;
}
export type Slot = 'idle' | 'ready' | 'walk' | 'run' | 'sprint' | 'block' | 'dodge' | 'deflect' | 'heal' | 'hit' | 'hitHeavy' | 'knockdown' | 'guardBreak' | 'broken' | 'execute' | 'executed' | 'dead' | `attack:${string}`;
export type ClipSet = Partial<Record<Slot, ClipSlot>>;

export const CLIPS: Partial<Record<Kind, ClipSet>> = {};

/** Seconds to cross-fade into a slot. Attacks, dodges and parries answer the button at once; the rest settle in. */
export const FADE: Partial<Record<string, number>> = { attack: 0.09, dodge: 0.07, deflect: 0.04, block: 0.1, hit: 0.05, hitHeavy: 0.05, knockdown: 0.07, guardBreak: 0.05, execute: 0.16, executed: 0.16, dead: 0.12 };
export const FADE_DEFAULT = 0.2;
