/**
 * Attack data. An attack is windup -> active -> recovery. The animation layer keys its poses to these
 * same phases, so changing a number here retimes both the hitbox and what the player sees.
 */
export interface AttackDef {
  id: string;
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  posture: number;
  /** Reach from the attacker's centre, and half-angle of the arc in front of them. */
  range: number;
  arc: number;
  /** Metres travelled from late windup to the end of the active frames. */
  lunge: number;
  stamina: number;
  hitstop: number;
  knockback: number;
  reaction: 'light' | 'heavy' | 'knockdown';
  /** Stamina drained from a blocking defender. */
  guardDamage: number;
  /** false = a perilous attack: it ignores block and parry and has to be dodged. */
  blockable: boolean;
  /** Fraction of windup during which the attacker still turns to track the target. */
  track: number;
  /** Seconds into recovery when the next attack may start. */
  comboAt: number;
  /** Follow-up attack that an enemy chains into. */
  chain?: string;
  /** If false, being parried does not end the chain. */
  parryRecoil?: boolean;
  /** Throws an ordinary foe to the ground if its posture holds. */
  topples?: boolean;
  /** Distance from a foe's middle at which it lands best, when that is not the usual one for a sword. */
  close?: number;
  /** A wave of light that leaves the blade and crosses `range` in the active frames. Armour, guard and balance count for nothing against it. */
  wave?: boolean;
  /** Ground shock centred ahead of the attacker: damages all round, visual only on the ground. */
  shock?: boolean;
}

const base: Omit<AttackDef, 'id' | 'windup' | 'active' | 'recovery' | 'damage' | 'posture'> = {
  range: 2.2, arc: 1.1, lunge: 0.7, stamina: 0, hitstop: 0.06, knockback: 1.6, reaction: 'light',
  guardDamage: 18, blockable: true, track: 0.75, comboAt: 0.12, parryRecoil: true,
};
const def = (
  a: Partial<AttackDef> & Pick<AttackDef, 'id' | 'windup' | 'active' | 'recovery' | 'damage' | 'posture'>,
): AttackDef => ({ ...base, ...a });

const list: AttackDef[] = [
  // ---- Ade with a sword: light chain. Quick to start, quick to flow on, and each blow commits a little more. ----
  def({ id: 'light1', windup: 0.14, active: 0.1, recovery: 0.34, damage: 20, posture: 10, stamina: 8, lunge: 0.9, comboAt: 0.07, hitstop: 0.06 }),
  def({ id: 'light2', windup: 0.14, active: 0.1, recovery: 0.36, damage: 20, posture: 10, stamina: 8, lunge: 0.85, comboAt: 0.08, hitstop: 0.065 }),
  def({ id: 'light3', windup: 0.18, active: 0.09, recovery: 0.4, damage: 23, posture: 13, stamina: 10, lunge: 1.1, range: 2.5, arc: 0.6, comboAt: 0.11, hitstop: 0.08, knockback: 2 }),
  def({ id: 'light4', windup: 0.27, active: 0.12, recovery: 0.56, damage: 30, posture: 24, stamina: 13, lunge: 1.1, comboAt: 0.27, hitstop: 0.12, knockback: 3.6, reaction: 'heavy' }),
  // ---- Ade with a sword: heavies. Slow, posture-focused. The branch comes out of a light chain. ----
  def({ id: 'heavy', windup: 0.4, active: 0.12, recovery: 0.52, damage: 38, posture: 36, stamina: 22, lunge: 1.4, range: 2.4, arc: 0.95, comboAt: 0.26, hitstop: 0.13, knockback: 3.8, reaction: 'heavy' }),
  def({ id: 'heavyBranch', windup: 0.32, active: 0.17, recovery: 0.55, damage: 36, posture: 40, stamina: 22, lunge: 1.0, range: 2.5, arc: 2.3, comboAt: 0.3, hitstop: 0.125, knockback: 4.2, reaction: 'heavy' }),
  def({ id: 'lunge', windup: 0.18, active: 0.12, recovery: 0.44, damage: 25, posture: 18, stamina: 13, lunge: 2.6, range: 2.6, arc: 0.55, comboAt: 0.14, hitstop: 0.095, knockback: 2.8, reaction: 'heavy' }),

  // ---- Ade: answers. Opened by a parry, a perfect dodge, and a heavy held to the full. ----
  def({ id: 'riposte', windup: 0.14, active: 0.1, recovery: 0.4, damage: 36, posture: 26, stamina: 5, lunge: 1.0, comboAt: 0.1, hitstop: 0.13, knockback: 3, reaction: 'heavy' }),
  def({ topples: true, id: 'counter', windup: 0.28, active: 0.1, recovery: 0.4, damage: 38, posture: 30, stamina: 0, lunge: 2.2, comboAt: 0.1, hitstop: 0.14, knockback: 3, reaction: 'heavy' }),
  def({ topples: true, id: 'judgment', windup: 0.42, active: 0.1, recovery: 0.82, damage: 80, posture: 70, stamina: 16, lunge: 2.4, range: 2.6, arc: 1.2, comboAt: 0.46, hitstop: 0.17, knockback: 6, reaction: 'knockdown', shock: true }),

  // ---- Ancestral Wrath: 120 to everyone in front of him out to `range`, and 80 to their balance, whatever they are made of. ----
  def({ id: 'wrath', windup: 0.5, active: 0.2, recovery: 0.5, damage: 120, posture: 80, stamina: 0, lunge: 0.7, range: 6, arc: 0.8, comboAt: 0.22, hitstop: 0.13, knockback: 5, reaction: 'heavy', wave: true }),

  // ---- Ade bare-handed: quicker than steel and weaker. The kick is what breaks a guard and buys room. ----
  def({ id: 'punch1', close: 0.98, windup: 0.12, active: 0.08, recovery: 0.28, damage: 12, posture: 8, stamina: 5, lunge: 0.8, range: 1.7, comboAt: 0.05, hitstop: 0.045, knockback: 1 }),
  def({ id: 'punch2', close: 1.02, windup: 0.13, active: 0.08, recovery: 0.28, damage: 12, posture: 8, stamina: 5, lunge: 0.7, range: 1.7, comboAt: 0.06, hitstop: 0.05, knockback: 1 }),
  def({ id: 'punch3', close: 0.98, windup: 0.13, active: 0.08, recovery: 0.3, damage: 13, posture: 10, stamina: 6, lunge: 0.7, range: 1.7, comboAt: 0.07, hitstop: 0.055, knockback: 1.2 }),
  def({ id: 'punch4', close: 0.84, windup: 0.2, active: 0.1, recovery: 0.48, damage: 20, posture: 20, stamina: 9, lunge: 0.8, range: 1.7, comboAt: 0.22, hitstop: 0.1, knockback: 2.8, reaction: 'heavy' }),
  def({ id: 'kick', close: 1.1, windup: 0.3, active: 0.11, recovery: 0.5, damage: 18, posture: 30, stamina: 16, lunge: 1.0, range: 2, comboAt: 0.26, hitstop: 0.11, knockback: 5.5, reaction: 'heavy' }),
  def({ topples: true, id: 'kickRun', close: 1.1, windup: 0.24, active: 0.12, recovery: 0.55, damage: 20, posture: 28, stamina: 14, lunge: 2.4, range: 2, comboAt: 0.3, hitstop: 0.12, knockback: 6, reaction: 'heavy' }),
  def({ id: 'punchHard', close: 1.02, windup: 0.14, active: 0.09, recovery: 0.36, damage: 26, posture: 26, stamina: 4, lunge: 1.0, range: 1.8, comboAt: 0.1, hitstop: 0.12, knockback: 3, reaction: 'heavy' }),
  def({ topples: true, id: 'punchCounter', close: 1.02, windup: 0.24, active: 0.1, recovery: 0.42, damage: 28, posture: 28, stamina: 0, lunge: 1.8, range: 1.8, comboAt: 0.12, hitstop: 0.13, knockback: 3.2, reaction: 'heavy' }),
  // ---- The arrow. Its timing is the bow's, in arsenal.ts; only what it does is here. ----
  def({ id: 'arrow', windup: 0, active: 0, recovery: 0, damage: 30, posture: 14, hitstop: 0.03, knockback: 1.4 }),

  // ---- Ashbound Soldier: honest cuts that wait, wound back, before they come. Every string ends in an opening. ----
  // `range` and `arc` only decide near misses here. Whether steel meets Ade is decided by the blade's recorded path.
  def({ id: 'soldierSlash', windup: 0.66, active: 0.12, recovery: 0.85, damage: 14, posture: 0, lunge: 1.5, range: 2.2 }),
  def({ id: 'soldierHeavy', windup: 1.0, active: 0.13, recovery: 1.2, damage: 25, posture: 0, lunge: 1.8, range: 2.3, reaction: 'heavy', guardDamage: 32, knockback: 3.4, hitstop: 0.09, track: 0.7 }),
  def({ id: 'soldierDouble', windup: 0.64, active: 0.12, recovery: 0.16, damage: 13, posture: 0, lunge: 1.3, range: 2.2, chain: 'soldierDouble2' }),
  def({ id: 'soldierDouble2', windup: 0.42, active: 0.12, recovery: 0.95, damage: 14, posture: 0, lunge: 1.0, range: 2.2 }),
  def({ id: 'soldierTriple', windup: 0.64, active: 0.12, recovery: 0.16, damage: 12, posture: 0, lunge: 1.3, range: 2.2, chain: 'soldierTriple2' }),
  def({ id: 'soldierTriple2', windup: 0.42, active: 0.12, recovery: 0.16, damage: 12, posture: 0, lunge: 0.9, range: 2.2, chain: 'soldierTriple3' }),
  def({ id: 'soldierTriple3', windup: 0.56, active: 0.13, recovery: 1.25, damage: 17, posture: 0, lunge: 1.2, range: 2.2, guardDamage: 24, knockback: 2.6 }),
  def({ id: 'soldierAnswer', windup: 0.52, active: 0.12, recovery: 0.8, damage: 14, posture: 0, lunge: 1.4, range: 2.2 }),

  // ---- Ashbound Straggler: bare hands. Wide, slow swings with a long way back from each, so that a punch has somewhere to go. ----
  def({ id: 'stragglerJab', windup: 0.58, active: 0.1, recovery: 0.8, damage: 11, posture: 0, lunge: 1.1, range: 1.65, arc: 0.75, guardDamage: 14, hitstop: 0.05 }),
  def({ id: 'stragglerRush', windup: 0.62, active: 0.1, recovery: 0.16, damage: 10, posture: 0, lunge: 1.2, range: 1.65, arc: 0.75, guardDamage: 14, hitstop: 0.05, chain: 'stragglerRush2' }),
  def({ id: 'stragglerRush2', windup: 0.44, active: 0.1, recovery: 1.0, damage: 13, posture: 0, lunge: 1.0, range: 1.65, arc: 0.75, guardDamage: 18, hitstop: 0.06 }),
  def({ id: 'stragglerKick', windup: 0.82, active: 0.12, recovery: 1.1, damage: 18, posture: 0, lunge: 1.7, range: 1.85, arc: 0.6, guardDamage: 34, hitstop: 0.09, knockback: 4, reaction: 'heavy', track: 0.7 }),

  // ---- Ashbound Commander: the first real duel. Ade's armour takes a fifth, so he loses 12 to a cut, 8 to each blow of the string, 22 to a heavy one.
  // The kick and the falling cut glint red: step out of them. A long way back from every heavy blow is where he is beaten. ----
  def({ id: 'cmdCut', windup: 0.62, active: 0.12, recovery: 0.85, damage: 15, posture: 0, lunge: 1.7, range: 2.3, guardDamage: 18 }),
  def({ id: 'cmdString', windup: 0.64, active: 0.12, recovery: 0.16, damage: 10, posture: 0, lunge: 1.5, range: 2.3, guardDamage: 14, chain: 'cmdString2' }),
  def({ id: 'cmdString2', windup: 0.56, active: 0.12, recovery: 0.16, damage: 10, posture: 0, lunge: 1.1, range: 2.3, guardDamage: 14, chain: 'cmdString3' }),
  def({ id: 'cmdString3', windup: 0.72, active: 0.13, recovery: 1.5, damage: 10, posture: 0, lunge: 1.5, range: 2.4, guardDamage: 22, knockback: 3.4, reaction: 'heavy', hitstop: 0.09 }),
  def({ id: 'cmdKick', windup: 0.7, active: 0.12, recovery: 1.2, damage: 12.5, posture: 0, lunge: 1.5, range: 2.05, arc: 0.6, blockable: false, guardDamage: 0, knockback: 7, reaction: 'heavy', hitstop: 0.1, track: 0.8 }),
  def({ id: 'cmdJudgment', windup: 0.9, active: 0.12, recovery: 1.8, damage: 27.5, posture: 0, lunge: 3.6, range: 2.7, arc: 0.8, blockable: false, knockback: 5, reaction: 'knockdown', hitstop: 0.13, track: 0.72, shock: true }),
  def({ id: 'cmdRise', windup: 0.86, active: 0.14, recovery: 1.6, damage: 27.5, posture: 0, lunge: 1.9, range: 2.5, guardDamage: 34, knockback: 4.4, reaction: 'heavy', hitstop: 0.1, track: 0.8 }),
  def({ id: 'cmdAnswer', windup: 0.6, active: 0.11, recovery: 0.85, damage: 12.5, posture: 0, lunge: 1.4, range: 2.3, guardDamage: 16 }),

  // ---- Corrupted Brute: long tells and a long reach. The hammer cannot be stopped by a guard; the sweeps can be parried by someone very sure of himself. ----
  def({ id: 'bruteSweep', windup: 0.86, active: 0.15, recovery: 0.2, damage: 22, posture: 0, lunge: 1.2, range: 3.0, knockback: 5, reaction: 'heavy', guardDamage: 46, hitstop: 0.1, track: 0.7, chain: 'bruteSweep2', parryRecoil: true }),
  def({ id: 'bruteSweep2', windup: 0.6, active: 0.14, recovery: 1.25, damage: 24, posture: 0, lunge: 1.1, range: 2.8, knockback: 5, reaction: 'heavy', guardDamage: 50, hitstop: 0.1, track: 0.65 }),
  def({ id: 'bruteBackhand', windup: 0.72, active: 0.14, recovery: 1.1, damage: 22, posture: 0, lunge: 0.9, range: 2.8, knockback: 4.5, reaction: 'heavy', guardDamage: 44, hitstop: 0.09, track: 0.65 }),
  def({ id: 'bruteHammer', windup: 1.05, active: 0.13, recovery: 1.35, damage: 32, posture: 0, lunge: 1.5, range: 3.3, arc: 0.6, knockback: 5, reaction: 'knockdown', guardDamage: 100, blockable: false, hitstop: 0.13, track: 0.72, shock: true }),
  def({ id: 'bruteSlam', windup: 1.55, active: 0.12, recovery: 1.7, damage: 40, posture: 0, lunge: 1.2, range: 3.6, arc: 1.2, knockback: 6, reaction: 'knockdown', guardDamage: 100, blockable: false, hitstop: 0.15, track: 0.6, shock: true }),

  // ---- Hollow General: 18 to 25 for an ordinary blow, 30 to 40 for a heavy one, 45 for the leap. Red light means a guard will not help. ----
  def({ id: 'genCut', windup: 0.74, active: 0.14, recovery: 0.2, damage: 20, posture: 0, lunge: 1.5, range: 3.2, guardDamage: 30, knockback: 2.6, hitstop: 0.08, chain: 'genCut2' }),
  def({ id: 'genCut2', windup: 0.52, active: 0.13, recovery: 1.05, damage: 22, posture: 0, lunge: 1.3, range: 3.2, guardDamage: 34, knockback: 3, hitstop: 0.09 }),
  def({ id: 'genCleave', windup: 0.78, active: 0.14, recovery: 1.05, damage: 24, posture: 0, lunge: 1.7, range: 3.2, guardDamage: 38, knockback: 3.4, hitstop: 0.09 }),
  def({ id: 'genReap', windup: 0.96, active: 0.14, recovery: 1.1, damage: 25, posture: 0, lunge: 1.5, range: 3.5, arc: 1.5, guardDamage: 42, knockback: 4, reaction: 'heavy', hitstop: 0.1, track: 0.7 }),
  def({ id: 'genKick', windup: 0.56, active: 0.12, recovery: 0.9, damage: 18, posture: 0, lunge: 1.2, range: 2.2, arc: 0.6, guardDamage: 60, knockback: 8, reaction: 'heavy', hitstop: 0.09, track: 0.8 }),
  def({ id: 'genRise', windup: 0.9, active: 0.14, recovery: 1.1, damage: 32, posture: 0, lunge: 2.0, range: 3.4, guardDamage: 56, knockback: 5, reaction: 'heavy', hitstop: 0.11, track: 0.78 }),
  def({ id: 'genSlam', windup: 1.45, active: 0.12, recovery: 1.5, damage: 38, posture: 0, lunge: 1.4, range: 4.2, arc: 1.3, guardDamage: 100, blockable: false, knockback: 6, reaction: 'knockdown', hitstop: 0.14, track: 0.62, shock: true }),
  def({ id: 'genJudgment', windup: 1.2, active: 0.12, recovery: 1.35, damage: 45, posture: 0, lunge: 4.8, range: 3.4, arc: 0.8, guardDamage: 100, blockable: false, knockback: 7, reaction: 'knockdown', hitstop: 0.16, track: 0.72, shock: true }),
  def({ id: 'genAnswer', windup: 0.58, active: 0.13, recovery: 0.85, damage: 20, posture: 0, lunge: 1.4, range: 3.2, guardDamage: 30, hitstop: 0.08 }),
  // What he learns in his second life: a wide reap, a cut back across, and then the ground itself. The first two can be parried, and a parry ends it. The last is red, and leaves him open longest.
  def({ id: 'genWake', windup: 0.94, active: 0.14, recovery: 0.2, damage: 24, posture: 0, lunge: 1.5, range: 3.5, arc: 1.5, guardDamage: 40, knockback: 2.4, hitstop: 0.09, track: 0.7, chain: 'genWake2' }),
  def({ id: 'genWake2', windup: 0.66, active: 0.14, recovery: 0.24, damage: 24, posture: 0, lunge: 1.4, range: 3.2, guardDamage: 38, knockback: 2.6, hitstop: 0.09, chain: 'genWake3' }),
  def({ id: 'genWake3', windup: 1.3, active: 0.12, recovery: 1.75, damage: 36, posture: 0, lunge: 1.4, range: 4.2, arc: 1.3, guardDamage: 100, blockable: false, knockback: 6, reaction: 'knockdown', hitstop: 0.14, track: 0.62, shock: true }),
  def({ id: 'genFury', windup: 0.62, active: 0.13, recovery: 0.16, damage: 20, posture: 0, lunge: 1.6, range: 3.2, guardDamage: 30, knockback: 2.4, hitstop: 0.08, chain: 'genFury2', parryRecoil: false }),
  def({ id: 'genFury2', windup: 0.52, active: 0.13, recovery: 0.16, damage: 20, posture: 0, lunge: 1.3, range: 3.2, guardDamage: 30, knockback: 2.4, hitstop: 0.08, chain: 'genFury3', parryRecoil: false }),
  def({ id: 'genFury3', windup: 0.72, active: 0.14, recovery: 1.2, damage: 30, posture: 0, lunge: 1.7, range: 3.3, guardDamage: 50, knockback: 4.6, reaction: 'heavy', hitstop: 0.11 }),

  // ---- Exiled Guardian: the exam. Quick strings, a delayed cut and a perilous thrust. ----
  def({ id: 'eliteCut1', windup: 0.5, active: 0.1, recovery: 0.12, damage: 13, posture: 0, lunge: 1.4, range: 2.6, chain: 'eliteCut2', parryRecoil: false }),
  def({ id: 'eliteCut2', windup: 0.32, active: 0.1, recovery: 0.16, damage: 13, posture: 0, lunge: 1.1, range: 2.6, chain: 'eliteCut3', parryRecoil: false }),
  def({ id: 'eliteCut3', windup: 0.62, active: 0.12, recovery: 0.95, damage: 18, posture: 0, lunge: 1.5, range: 2.7, reaction: 'heavy', guardDamage: 32, hitstop: 0.09 }),
  def({ id: 'eliteDelay', windup: 1.05, active: 0.12, recovery: 0.85, damage: 20, posture: 0, lunge: 2.0, range: 2.8, arc: 0.9, reaction: 'heavy', guardDamage: 36, hitstop: 0.1, track: 0.85 }),
  def({ id: 'eliteThrust', windup: 0.88, active: 0.16, recovery: 1.05, damage: 26, posture: 0, lunge: 4.4, range: 2.7, arc: 0.42, reaction: 'knockdown', blockable: false, knockback: 5, hitstop: 0.12, track: 0.82 }),
  def({ id: 'eliteCounter', windup: 0.34, active: 0.1, recovery: 0.7, damage: 14, posture: 0, lunge: 1.1, range: 2.5 }),
  def({ id: 'eliteAsh1', windup: 0.44, active: 0.12, recovery: 0.12, damage: 14, posture: 0, lunge: 2.0, range: 2.7, arc: 1.5, chain: 'eliteAsh2', parryRecoil: false }),
  def({ id: 'eliteAsh2', windup: 0.34, active: 0.12, recovery: 0.14, damage: 14, posture: 0, lunge: 1.4, range: 2.7, arc: 1.5, chain: 'eliteAshSlam', parryRecoil: false }),
  def({ id: 'eliteAshSlam', windup: 0.92, active: 0.14, recovery: 1.3, damage: 28, posture: 0, lunge: 1.8, range: 4.0, arc: Math.PI, reaction: 'knockdown', blockable: false, knockback: 6, hitstop: 0.14, track: 0.7, shock: true }),
];

export const ATTACKS: Record<string, AttackDef> = Object.fromEntries(list.map((a) => [a.id, a]));
/** From this point in a chain a heavy input becomes the wide posture-breaking branch. */
export const HEAVY_BRANCH_FROM = 1;
export const attackLength = (a: AttackDef) => a.windup + a.active + a.recovery;
