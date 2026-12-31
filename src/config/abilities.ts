/**
 * Places kept for Ade's spiritual powers. Only Ancestral Awakening has a performance so far, and no power is unlocked in
 * the story yet: that belongs to the spiritual path, which is a later milestone. Rules for a power are attached with
 * sim.abilities.on(id, { start, peak, end, tick }), so nothing here or in the controller has to change to add one.
 */
export type AbilityId = 'ancestralAwakening' | 'veilShift' | 'spiritBreaker' | 'ancestralEcho' | 'sharedOath';
export interface AbilityDef {
  name: string;
  /** Length of the performance and the moment its power is released. */
  duration: number; peak: number;
  /** How long the effect lasts after the peak, and the wait before it can be used again. */
  lasts: number; rest: number;
  /** Needs a companion at Ade's side. Reserved for cooperative attacks with Amara. */
  companion?: boolean;
  /** True once there is something to show. */
  performed: boolean;
}
export const ABILITIES: Record<AbilityId, AbilityDef> = {
  ancestralAwakening: { name: 'Ancestral Awakening', duration: 2.1, peak: 0.95, lasts: 8, rest: 3, performed: true },
  veilShift: { name: 'Veil Shift', duration: 0.6, peak: 0.2, lasts: 0, rest: 6, performed: false },
  spiritBreaker: { name: 'Spirit Breaker', duration: 1.6, peak: 0.8, lasts: 0, rest: 12, performed: false },
  ancestralEcho: { name: 'Ancestral Echo', duration: 1.0, peak: 0.4, lasts: 5, rest: 14, performed: false },
  sharedOath: { name: 'Shared Oath', duration: 1.8, peak: 0.9, lasts: 0, rest: 20, companion: true, performed: false },
};
