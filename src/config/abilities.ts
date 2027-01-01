/**
 * Ade's spiritual powers. Ancestral Wrath is the first: he earns it by kneeling at the shrine with the Oathkeeper in his hand.
 * The others are places kept for later. Extra rules for a power are attached with sim.abilities.on(id, { start, peak, end, tick }).
 */
export type AbilityId = 'ancestralWrath' | 'veilShift' | 'spiritBreaker' | 'ancestralEcho' | 'sharedOath';
export interface AbilityDef {
  name: string;
  /** The blow it is performed as, from attacks.ts. Its timing comes from there, and it is struck with the Oathkeeper. */
  attack?: string;
  /** Without one: length of the performance and the moment its power is released. */
  duration: number; peak: number;
  /** How long the effect lasts after the peak. */
  lasts: number;
  /** The wait before it can be used again. For a blow it is counted from the moment he begins it. */
  rest: number;
  /** Needs a companion at Ade's side. Reserved for cooperative attacks with Amara. */
  companion?: boolean;
  /** True once there is something to show. */
  performed: boolean;
}
export const ABILITIES: Record<AbilityId, AbilityDef> = {
  ancestralWrath: { name: 'Ancestral Wrath', attack: 'wrath', duration: 0, peak: 0, lasts: 0, rest: 25, performed: true },
  veilShift: { name: 'Veil Shift', duration: 0.6, peak: 0.2, lasts: 0, rest: 6, performed: false },
  spiritBreaker: { name: 'Spirit Breaker', duration: 1.6, peak: 0.8, lasts: 0, rest: 12, performed: false },
  ancestralEcho: { name: 'Ancestral Echo', duration: 1.0, peak: 0.4, lasts: 5, rest: 14, performed: false },
  sharedOath: { name: 'Shared Oath', duration: 1.8, peak: 0.9, lasts: 0, rest: 20, companion: true, performed: false },
};
