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
  // ---- Ade: light chain. Each blow commits a little more and pays a little more. ----
  def({ id: 'light1', windup: 0.17, active: 0.1, recovery: 0.36, damage: 11, posture: 9, stamina: 7, lunge: 0.8, comboAt: 0.1, hitstop: 0.055 }),
  def({ id: 'light2', windup: 0.16, active: 0.1, recovery: 0.38, damage: 12, posture: 10, stamina: 7, lunge: 0.75, comboAt: 0.11, hitstop: 0.06 }),
  def({ id: 'light3', windup: 0.21, active: 0.09, recovery: 0.42, damage: 15, posture: 13, stamina: 9, lunge: 1.1, range: 2.5, arc: 0.6, comboAt: 0.14, hitstop: 0.075 }),
  def({ id: 'light4', windup: 0.31, active: 0.12, recovery: 0.6, damage: 24, posture: 24, stamina: 12, lunge: 1.0, comboAt: 0.32, hitstop: 0.115, knockback: 3.4, reaction: 'heavy' }),
  // ---- Ade: heavies. Slow, posture-focused. The branch comes out of a light chain. ----
  def({ id: 'heavy', windup: 0.46, active: 0.12, recovery: 0.56, damage: 27, posture: 32, stamina: 20, lunge: 1.3, range: 2.4, arc: 0.95, comboAt: 0.3, hitstop: 0.125, knockback: 3.6, reaction: 'heavy' }),
  def({ id: 'heavyBranch', windup: 0.36, active: 0.17, recovery: 0.58, damage: 23, posture: 38, stamina: 20, lunge: 0.9, range: 2.5, arc: 2.3, comboAt: 0.34, hitstop: 0.12, knockback: 4, reaction: 'heavy' }),
  def({ id: 'lunge', windup: 0.2, active: 0.12, recovery: 0.46, damage: 19, posture: 18, stamina: 13, lunge: 2.6, range: 2.6, arc: 0.55, comboAt: 0.16, hitstop: 0.09, knockback: 2.6, reaction: 'heavy' }),

  // ---- Ade: answers. Opened by a parry, a perfect dodge, and a heavy held to the full. ----
  def({ id: 'riposte', windup: 0.15, active: 0.1, recovery: 0.42, damage: 22, posture: 22, stamina: 5, lunge: 1.0, comboAt: 0.12, hitstop: 0.12, knockback: 3, reaction: 'heavy' }),
  def({ topples: true, id: 'counter', windup: 0.3, active: 0.1, recovery: 0.42, damage: 24, posture: 26, stamina: 0, lunge: 2.2, comboAt: 0.12, hitstop: 0.13, knockback: 3, reaction: 'heavy' }),
  def({ topples: true, id: 'judgment', windup: 0.42, active: 0.1, recovery: 0.82, damage: 50, posture: 62, stamina: 14, lunge: 2.4, range: 2.6, arc: 1.2, comboAt: 0.46, hitstop: 0.17, knockback: 6, reaction: 'knockdown', shock: true }),

  // ---- Ashbound Soldier: honest cuts that wait, wound back, before they come. Every string ends in an opening. ----
  // `range` and `arc` only decide near misses here. Whether steel meets Ade is decided by the blade's recorded path.
  def({ id: 'soldierSlash', windup: 0.66, active: 0.12, recovery: 0.85, damage: 8, posture: 0, lunge: 1.5, range: 2.2 }),
  def({ id: 'soldierHeavy', windup: 1.0, active: 0.13, recovery: 1.2, damage: 14, posture: 0, lunge: 1.8, range: 2.3, reaction: 'heavy', guardDamage: 32, knockback: 3.4, hitstop: 0.09, track: 0.7 }),
  def({ id: 'soldierDouble', windup: 0.64, active: 0.12, recovery: 0.16, damage: 8, posture: 0, lunge: 1.3, range: 2.2, chain: 'soldierDouble2' }),
  def({ id: 'soldierDouble2', windup: 0.42, active: 0.12, recovery: 0.95, damage: 8, posture: 0, lunge: 1.0, range: 2.2 }),
  def({ id: 'soldierTriple', windup: 0.64, active: 0.12, recovery: 0.16, damage: 8, posture: 0, lunge: 1.3, range: 2.2, chain: 'soldierTriple2' }),
  def({ id: 'soldierTriple2', windup: 0.42, active: 0.12, recovery: 0.16, damage: 8, posture: 0, lunge: 0.9, range: 2.2, chain: 'soldierTriple3' }),
  def({ id: 'soldierTriple3', windup: 0.56, active: 0.13, recovery: 1.25, damage: 10, posture: 0, lunge: 1.2, range: 2.2, guardDamage: 24, knockback: 2.6 }),
  def({ id: 'soldierAnswer', windup: 0.52, active: 0.12, recovery: 0.8, damage: 8, posture: 0, lunge: 1.4, range: 2.2 }),

  // ---- Corrupted Brute: long tells, long reach, punishing if ignored. Heavy guard damage. ----
  def({ id: 'bruteSweep', windup: 0.95, active: 0.2, recovery: 1.05, damage: 26, posture: 0, lunge: 1.1, range: 3.1, arc: 1.45, knockback: 5, reaction: 'heavy', guardDamage: 42, hitstop: 0.1, track: 0.6 }),
  def({ id: 'bruteBackhand', windup: 0.6, active: 0.16, recovery: 1.1, damage: 22, posture: 0, lunge: 0.8, range: 2.8, arc: 1.5, knockback: 4.5, reaction: 'heavy', guardDamage: 36, hitstop: 0.09, track: 0.6 }),
  def({ id: 'bruteSlam', windup: 1.2, active: 0.14, recovery: 1.45, damage: 38, posture: 0, lunge: 1.4, range: 3.4, arc: 1.2, knockback: 6, reaction: 'knockdown', guardDamage: 100, blockable: false, hitstop: 0.13, track: 0.65, shock: true }),

  // ---- Exiled Guardian: the exam. Quick strings, a delayed cut and a perilous thrust. ----
  def({ id: 'eliteCut1', windup: 0.5, active: 0.1, recovery: 0.12, damage: 15, posture: 0, lunge: 1.4, range: 2.6, chain: 'eliteCut2', parryRecoil: false }),
  def({ id: 'eliteCut2', windup: 0.32, active: 0.1, recovery: 0.16, damage: 15, posture: 0, lunge: 1.1, range: 2.6, chain: 'eliteCut3', parryRecoil: false }),
  def({ id: 'eliteCut3', windup: 0.62, active: 0.12, recovery: 0.95, damage: 24, posture: 0, lunge: 1.5, range: 2.7, reaction: 'heavy', guardDamage: 32, hitstop: 0.09 }),
  def({ id: 'eliteDelay', windup: 1.05, active: 0.12, recovery: 0.85, damage: 27, posture: 0, lunge: 2.0, range: 2.8, arc: 0.9, reaction: 'heavy', guardDamage: 36, hitstop: 0.1, track: 0.85 }),
  def({ id: 'eliteThrust', windup: 0.88, active: 0.16, recovery: 1.05, damage: 32, posture: 0, lunge: 4.4, range: 2.7, arc: 0.42, reaction: 'knockdown', blockable: false, knockback: 5, hitstop: 0.12, track: 0.82 }),
  def({ id: 'eliteCounter', windup: 0.34, active: 0.1, recovery: 0.7, damage: 17, posture: 0, lunge: 1.1, range: 2.5 }),
  def({ id: 'eliteAsh1', windup: 0.44, active: 0.12, recovery: 0.12, damage: 17, posture: 0, lunge: 2.0, range: 2.7, arc: 1.5, chain: 'eliteAsh2', parryRecoil: false }),
  def({ id: 'eliteAsh2', windup: 0.34, active: 0.12, recovery: 0.14, damage: 17, posture: 0, lunge: 1.4, range: 2.7, arc: 1.5, chain: 'eliteAshSlam', parryRecoil: false }),
  def({ id: 'eliteAshSlam', windup: 0.92, active: 0.14, recovery: 1.3, damage: 36, posture: 0, lunge: 1.8, range: 4.0, arc: Math.PI, reaction: 'knockdown', blockable: false, knockback: 6, hitstop: 0.14, track: 0.7, shock: true }),
];

export const ATTACKS: Record<string, AttackDef> = Object.fromEntries(list.map((a) => [a.id, a]));
export const LIGHT_CHAIN = ['light1', 'light2', 'light3', 'light4'] as const;
/** From this point in a chain a heavy input becomes the wide posture-breaking branch. */
export const HEAVY_BRANCH_FROM = 1;
export const attackLength = (a: AttackDef) => a.windup + a.active + a.recovery;
