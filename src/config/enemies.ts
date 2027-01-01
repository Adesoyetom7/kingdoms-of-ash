import type { WeaponId } from './weapons';

export type EnemyKind = 'straggler' | 'soldier' | 'commander' | 'brute' | 'general' | 'guardian';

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
  /** Share of posture damage that gets through, for those who stand firmer than their size. Parries count in full. */
  poise?: number;
  /** Share of a blow that armour turns while he still has his footing. Once his posture is broken every blow counts in full. */
  plate?: number;
  /** Seconds taken off the wait before its next attack by every blow it takes: pressing it hard is what brings it on. */
  temper?: number;
  /** Attacks that cannot be interrupted once started. */
  armored: boolean;
  /** An armoured one whose blows can still be stopped: a heavy blow while he winds up, a light one early in it. Never a red one, and not again for this many seconds. */
  yields?: number;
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
  /** It will not be beaten on the spot for ever: after this many blows in a row it sets its feet, and answers through the next ones. */
  answer?: { after: number; attack: string };
  /** What an execution takes, for those who are not finished by one. They fall only when less than this is left. */
  executeDamage?: number;
  /** Changes of mind in the middle of one long fight, by the share of health left. Each begins with a shout that cannot be struck through. */
  stages?: { at: number; shout: number; attacks: AttackChoice[]; cooldown: [number, number]; speed: number; says?: string; /** Throws back whoever stands close. */ burst?: boolean; /** He goes down, and is filled again: see RESURRECTION. */ rises?: boolean }[];
  phases?: { hp: number; posture: number; attacks: AttackChoice[]; cooldown: [number, number]; speed: number }[];
}

/**
 * The Resurrection of the Hollow: the General's second life. It comes once in a fight, however he is brought to it, and nothing can carry him past it.
 * Change the numbers here; the rules (simulation.ts, combat.ts), the picture and the sound all read them.
 */
export const RESURRECTION = {
  /** Share of his health at which he falls, and the share he gets up with. */
  at: 0.4, to: 0.7,
  /** His posture when he rises, as a share of what breaks it. 0 is whole again. */
  posture: 0,
  /** His blows come this much faster from then on, and ordinary blows and arrows take this much less from him. Ancestral Wrath and finishing blows are not weakened. */
  attackSpeed: 1.15, resist: 0.2,
  /** Seconds: the whole of it, when health runs back in, when he gets off his knees, and when the Ash bursts out of him. It throws Ade back and hurts nobody. */
  time: 5.4, fill: [1.7, 3.6], stands: 2.9, burst: 4.1, speaks: 1.5,
  /** Seconds after it before his first blow. */
  grace: 0.9,
} as const;

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  /** What is left of the levy: soldiers who lost shield and sword and fight with their hands. Slow to turn, open after every blow. */
  straggler: {
    kind: 'straggler', name: 'Ashbound Straggler', radius: 0.36, height: 1.8, scale: 1,
    hp: 95, posture: 72, postureRegen: 8,
    walkSpeed: 0.95, chaseSpeed: 3.3, strafeSpeed: 1.15, turnRate: 4.6, attackTurn: 2.4,
    sight: 11, sightHalfAngle: 0.95, hearing: 3.2, notice: 1.1, memory: 4, leash: 24, holdRange: 2.9,
    attacks: [
      { id: 'stragglerJab', min: 0, max: 2.2, weight: 4 },
      { id: 'stragglerRush', min: 0, max: 2.3, weight: 3 },
      { id: 'stragglerKick', min: 0.9, max: 2.9, weight: 2 },
    ],
    cooldown: [0.7, 1.5], armored: false, brokenTime: 3.6, knockbackTaken: 1.15, topples: true, parried: 26, answer: { after: 4, attack: 'stragglerKick' },
  },
  soldier: {
    kind: 'soldier', name: 'Ashbound Soldier', radius: 0.36, height: 1.8, scale: 1,
    hp: 130, posture: 94, postureRegen: 9,
    // Ade walks at 1.75 and runs at 5, so a soldier can be outrun but never strolled away from.
    walkSpeed: 1.15, chaseSpeed: 3.7, strafeSpeed: 1.3, turnRate: 5.5, attackTurn: 2.6,
    sight: 13, sightHalfAngle: 1.05, hearing: 3.4, notice: 0.9, memory: 5, leash: 26, holdRange: 3.4,
    attacks: [
      { id: 'soldierSlash', min: 0, max: 2.9, weight: 5 },
      { id: 'soldierDouble', min: 0, max: 2.7, weight: 3 },
      { id: 'soldierTriple', min: 0, max: 2.7, weight: 1.5 },
      { id: 'soldierHeavy', min: 1.2, max: 3.1, weight: 2 },
    ],
    cooldown: [0.6, 1.3], armored: false, brokenTime: 3.6, knockbackTaken: 1, topples: true, blade: 'ashboundBlade', parried: 24, answer: { after: 3, attack: 'soldierAnswer' },
    shield: { raise: 0.4, hold: [0.7, 1.3], rest: 5, blocks: 2, postureTaken: 0.6, counter: 'soldierAnswer', counterChance: 0.5 },
  },
  /** The first of the king's officers. Reads a careless swing, kicks a raised guard open, and calls for help when he is losing. */
  commander: {
    kind: 'commander', name: 'The Ashbound Commander', radius: 0.4, height: 2.0, scale: 1,
    hp: 280, posture: 100, postureRegen: 7,
    walkSpeed: 1.3, chaseSpeed: 4.0, strafeSpeed: 1.5, turnRate: 6, attackTurn: 3.1,
    sight: 40, sightHalfAngle: Math.PI, hearing: 40, leash: 60, holdRange: 3.3,
    attacks: [
      { id: 'cmdCut', min: 0, max: 3.0, weight: 4 },
      { id: 'cmdString', min: 0, max: 3.0, weight: 4 },
      { id: 'cmdKick', min: 0, max: 2.6, weight: 2 },
      { id: 'cmdJudgment', min: 2.2, max: 5.6, weight: 3 },
    ],
    cooldown: [0.6, 1.2], armored: true, yields: 4, brokenTime: 3.6, knockbackTaken: 0.5, blade: 'ashboundBlade', parried: 30, executeDamage: 60, poise: 0.55, plate: 0.3, temper: 0.2,
    shield: { raise: 0.45, hold: [0.7, 1.2], rest: 4, blocks: 2, postureTaken: 0.6, counter: 'cmdAnswer', counterChance: 0.5 },
    phases: [],
    stages: [{ at: 0.5, shout: 2.6, speed: 1.1, cooldown: [0.5, 1.0], says: 'commanderCalls', attacks: [
      { id: 'cmdCut', min: 0, max: 3.0, weight: 2 }, { id: 'cmdString', min: 0, max: 3.0, weight: 4 }, { id: 'cmdKick', min: 0, max: 2.6, weight: 2 }, { id: 'cmdRise', min: 0, max: 3.2, weight: 3 }, { id: 'cmdJudgment', min: 2.2, max: 5.8, weight: 4 },
    ] }],
  },
  /** A thing of weight: nothing interrupts him, and the hammer goes through any guard. He is slow to turn and slower to lift it again. */
  brute: {
    kind: 'brute', name: 'Corrupted Brute', radius: 0.6, height: 2.4, scale: 1,
    hp: 480, posture: 210, postureRegen: 8,
    walkSpeed: 1.0, chaseSpeed: 2.9, strafeSpeed: 0.85, turnRate: 3, attackTurn: 1.7,
    sight: 15, sightHalfAngle: 1.2, hearing: 4.5, leash: 30, holdRange: 3.8,
    attacks: [
      { id: 'bruteSweep', min: 0, max: 3.5, weight: 3 },
      { id: 'bruteBackhand', min: 0, max: 3.0, weight: 3 },
      { id: 'bruteHammer', min: 1.4, max: 4.0, weight: 3 },
      { id: 'bruteSlam', min: 0, max: 4.6, weight: 2 },
    ],
    cooldown: [0.6, 1.2], armored: true, brokenTime: 4, knockbackTaken: 0.15, blade: 'ashbreakerMaul', parried: 34, executeDamage: 130, poise: 0.5, temper: 0.35, plate: 0.35,
  },
  /** The king's general. Three changes of mind in one fight; the numbers are the brief's. */
  general: {
    kind: 'general', name: 'The Hollow General', radius: 0.55, height: 2.8, scale: 1,
    hp: 900, posture: 250, postureRegen: 14,
    walkSpeed: 1.45, chaseSpeed: 4.3, strafeSpeed: 1.5, turnRate: 5.6, attackTurn: 2.8,
    sight: 60, sightHalfAngle: Math.PI, hearing: 60, leash: 90, holdRange: 3.9,
    // I. The Fallen Commander: measured, long tells, a soldier's fight.
    attacks: [
      { id: 'genCut', min: 0, max: 3.9, weight: 4 },
      { id: 'genCleave', min: 0, max: 4.0, weight: 3 },
      { id: 'genReap', min: 1.0, max: 4.4, weight: 3 },
      { id: 'genKick', min: 0, max: 2.1, weight: 2 },
    ],
    cooldown: [0.45, 0.9], armored: true, brokenTime: 4.2, knockbackTaken: 0.15, blade: 'crownslayer', parried: 34, executeDamage: 130, poise: 0.45, temper: 0.35, plate: 0.35,
    guard: { chance: 0.22, postureTaken: 0.5, counter: 'genAnswer' },
    phases: [],
    stages: [
      // II. The Corruption Awakens: slams, rising cuts, shock through the ground.
      { at: 0.7, shout: 3.4, speed: 1.08, cooldown: [0.35, 0.8], says: 'generalChange', burst: true, attacks: [
        { id: 'genCut', min: 0, max: 3.9, weight: 3 }, { id: 'genRise', min: 0, max: 4.2, weight: 3 }, { id: 'genSlam', min: 0, max: 4.8, weight: 3 }, { id: 'genReap', min: 1.0, max: 4.4, weight: 2 }, { id: 'genKick', min: 0, max: 2.1, weight: 1 }, { id: 'genJudgment', min: 3.4, max: 7.5, weight: 4 },
      ] },
      // The Resurrection of the Hollow. He falls, once, and the Ash gets him up again. What it gives him is in RESURRECTION below.
      { at: RESURRECTION.at, shout: RESURRECTION.time, speed: 1.14, cooldown: [0.35, 0.75], says: 'generalRises', burst: true, rises: true, attacks: [
        { id: 'genWake', min: 0, max: 4.2, weight: 4 }, { id: 'genFury', min: 0, max: 3.9, weight: 2 }, { id: 'genRise', min: 0, max: 4.2, weight: 2 }, { id: 'genSlam', min: 0, max: 4.8, weight: 2 }, { id: 'genKick', min: 0, max: 2.1, weight: 1 }, { id: 'genJudgment', min: 3.4, max: 7.5, weight: 4 },
      ] },
      // III. The Hollow Kingmaker: closer, angrier, and a little quicker to recover.
      { at: 0.3, shout: 2.8, speed: 1.16, cooldown: [0.2, 0.55], says: 'generalLast', burst: true, attacks: [
        { id: 'genFury', min: 0, max: 3.9, weight: 3 }, { id: 'genWake', min: 0, max: 4.2, weight: 3 }, { id: 'genRise', min: 0, max: 4.2, weight: 2 }, { id: 'genSlam', min: 0, max: 4.8, weight: 2 }, { id: 'genCleave', min: 0, max: 4.0, weight: 2 }, { id: 'genKick', min: 0, max: 2.1, weight: 1 }, { id: 'genJudgment', min: 3.0, max: 8, weight: 4 },
      ] },
    ],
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
