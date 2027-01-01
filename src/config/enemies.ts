import type { WeaponId } from './weapons';

export type EnemyKind = 'soldier' | 'brute' | 'guardian';

export interface AttackChoice { id: string; min: number; max: number; weight: number }

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  radius: number;
  height: number;
  scale: number;
  hp: number;
  posture: number;
  postureRegen: number;
  walkSpeed: number;
  chaseSpeed: number;
  strafeSpeed: number;
  turnRate: number;
  /** Turning speed while winding up a blow. Slower, so stepping round a blow works. */
  attackTurn?: number;
  sight: number;
  sightHalfAngle: number;
  /** Notices Ade on any side within this distance, twice as far when sprinting. Sight and hearing are both stopped by walls. */
  hearing: number;
  /** Seconds in plain view at the edge of sight before suspicion becomes certainty. Closer is quicker. */
  notice?: number;
  /** Seconds it goes on hunting after losing sight of Ade. It searches the last place it saw. */
  memory?: number;
  leash: number;
  /** Distance the enemy likes to hold while waiting for a turn to attack. */
  holdRange: number;
  attacks: AttackChoice[];
  cooldown: [number, number];
  /** Attacks that cannot be interrupted once started. */
  armored: boolean;
  /** Chance to turn aside a hit when not attacking or staggered. Two hits in a row always meet a guard. */
  guard?: { chance: number; postureTaken: number; counter: string };
  /** A shield that can be seen going up. It rises when Ade swings, lasts a moment, and cannot rise again for `rest` seconds. */
  shield?: { raise: number; hold: [number, number]; rest: number; /** Light blows it stops before it drops. */ blocks: number; postureTaken: number; counter: string; counterChance: number };
  /** Weapon whose recorded path decides its hits. Without one, reach and arc decide. */
  blade?: WeaponId;
  /** Can be thrown to the ground. */
  topples?: boolean;
  /** Posture lost to a perfect parry, when it is not the usual amount. */
  parried?: number;
  brokenTime: number;
  knockbackTaken: number;
  phases?: { hp: number; posture: number; attacks: AttackChoice[]; cooldown: [number, number]; speed: number }[];
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  soldier: {
    kind: 'soldier', name: 'Ashbound Soldier', radius: 0.36, height: 1.8, scale: 1,
    hp: 100, posture: 64, postureRegen: 9,
    // Ade walks at 1.75 and runs at 5, so a soldier can be outrun but never strolled away from.
    walkSpeed: 1.15, chaseSpeed: 3.7, strafeSpeed: 1.3, turnRate: 5.5, attackTurn: 2.6,
    sight: 13, sightHalfAngle: 1.05, hearing: 3.4, notice: 0.9, memory: 5, leash: 26, holdRange: 3.4,
    attacks: [
      { id: 'soldierSlash', min: 0, max: 2.9, weight: 5 },
      { id: 'soldierDouble', min: 0, max: 2.7, weight: 3 },
      { id: 'soldierTriple', min: 0, max: 2.7, weight: 1.5 },
      { id: 'soldierHeavy', min: 1.2, max: 3.1, weight: 2 },
    ],
    cooldown: [0.6, 1.3], armored: false, brokenTime: 3.6, knockbackTaken: 1, topples: true, blade: 'ashboundBlade', parried: 24,
    shield: { raise: 0.4, hold: [0.7, 1.3], rest: 5, blocks: 2, postureTaken: 0.6, counter: 'soldierAnswer', counterChance: 0.5 },
  },
  brute: {
    kind: 'brute', name: 'Corrupted Brute', radius: 0.62, height: 2.5, scale: 1.36,
    hp: 170, posture: 115, postureRegen: 7,
    walkSpeed: 0.95, chaseSpeed: 2.5, strafeSpeed: 0.8, turnRate: 2.7,
    sight: 13, sightHalfAngle: 1.2, hearing: 4.5, leash: 24, holdRange: 4.2,
    attacks: [
      { id: 'bruteSweep', min: 0, max: 3.9, weight: 4 },
      { id: 'bruteBackhand', min: 0, max: 3.0, weight: 3 },
      { id: 'bruteSlam', min: 1.6, max: 4.6, weight: 3 },
    ],
    cooldown: [1.1, 2.0], armored: true, brokenTime: 4.2, knockbackTaken: 0.25,
  },
  guardian: {
    kind: 'guardian', name: 'The Exiled Guardian', radius: 0.42, height: 2.05, scale: 1.13,
    hp: 420, posture: 150, postureRegen: 10,
    walkSpeed: 1.5, chaseSpeed: 4.0, strafeSpeed: 1.6, turnRate: 6.5,
    sight: 40, sightHalfAngle: Math.PI, hearing: 40, leash: 80, holdRange: 3.6,
    attacks: [
      { id: 'eliteCut1', min: 0, max: 3.4, weight: 5 },
      { id: 'eliteDelay', min: 1.2, max: 4.4, weight: 3 },
      { id: 'eliteThrust', min: 3.0, max: 6.8, weight: 4 },
    ],
    cooldown: [0.9, 1.7], armored: true, brokenTime: 4, knockbackTaken: 0.45,
    guard: { chance: 0.35, postureTaken: 0.45, counter: 'eliteCounter' },
    phases: [
      {
        hp: 380, posture: 165, cooldown: [0.55, 1.25], speed: 1.18,
        attacks: [
          { id: 'eliteAsh1', min: 0, max: 4.4, weight: 5 },
          { id: 'eliteCut1', min: 0, max: 3.4, weight: 3 },
          { id: 'eliteDelay', min: 1.2, max: 4.6, weight: 3 },
          { id: 'eliteThrust', min: 2.8, max: 7.2, weight: 4 },
        ],
      },
    ],
  },
};
