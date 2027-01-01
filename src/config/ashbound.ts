import type { AttackSegment, Segment } from './heroMotion';
import type { WeaponId } from './weapons';

/**
 * The official Ashbound Soldier: which part of which clip in ashbound_soldier.glb plays for each thing a soldier does.
 * Times are seconds in the source clip. How long a blow takes is in attacks.ts; the clip is stretched so that its strike
 * meets the strike in the rules. Only type imports, so Node tools can read it. After changing an attack segment or the
 * blade's hold in weapons.ts, run `npm run bake:blade`.
 */
export const ASHBOUND = { url: 'models/private/ashbound-soldier.glb', height: 1.8, modelHeight: 1.8, blade: 'ashboundBlade', shield: 'fallenSunShield' } as const;

/** `hold` is the wound-back pose each blow waits in, so the player can read it; `snap` is how fast it then comes. */
export const ASHBOUND_ATTACKS: Record<string, AttackSegment> = {
  soldierSlash: { clip: 'Right_Hand_Sword_Slash', from: 0.04, hold: 0.37, snap: 0.17, hit: 0.54, through: 0.69, to: 1.25 },
  soldierAnswer: { clip: 'Right_Hand_Sword_Slash', from: 0.12, hold: 0.37, snap: 0.17, hit: 0.54, through: 0.69, to: 1.2 },
  soldierHeavy: { clip: 'Reaping_Swing', from: 1.96, hold: 2.36, snap: 0.15, hit: 2.52, through: 2.68, to: 3.12, aim: -0.25 },
  soldierDouble: { clip: 'Triple_Combo_Attack', from: 0.3, hold: 0.57, snap: 0.14, hit: 0.705, through: 0.82, to: 1.04, aim: 0.22 },
  soldierDouble2: { clip: 'Triple_Combo_Attack', from: 1.04, hold: 1.3, snap: 0.17, hit: 1.49, through: 1.64, to: 2.0, aim: -0.4 },
  soldierTriple: { clip: 'Triple_Combo_Attack', from: 0.3, hold: 0.57, snap: 0.14, hit: 0.705, through: 0.82, to: 1.04, aim: 0.22 },
  soldierTriple2: { clip: 'Triple_Combo_Attack', from: 1.04, hold: 1.3, snap: 0.17, hit: 1.49, through: 1.64, to: 1.92, aim: -0.4 },
  soldierTriple3: { clip: 'Triple_Combo_Attack', from: 1.92, hold: 2.02, snap: 0.16, hit: 2.17, through: 2.33, to: 3.1, aim: 0.2 },
};

export const ASHBOUND_CLIPS = {
  idle: { clip: 'Idle', from: 0, to: 4 },
  /** The combat alert clip opens with a low, still guard. The turn after it is left out: the controller turns the body. */
  stance: { clip: 'Sword_and_Shield_Alert_Turn_Left', from: 0, to: 0.24 },
  walk: { clip: 'Walking', from: 0, to: 1.0333 },
  run: { clip: 'Running', from: 0, to: 0.6333 },
  /** The parry clip crosses the sword in front of him, straight through a real shield, so he guards from the low stance with the shield raised (BRACE). */
  guard: { clip: 'Sword_and_Shield_Alert_Turn_Left', from: 0, to: 0.24 },
  /** A blow taken on the shield. */
  guardHit: { clip: 'Sword_Parry_Backward', from: 0.02, to: 0.55 },
  /** Thrown back by a parry or a beaten guard: the same clip, carried through its deepest point. */
  recoil: { clip: 'Sword_Parry_Backward', from: 0.12, to: 1.2 },
  hitFront: { clip: 'Hit_Reaction_1', from: 0.05, to: 0.8 },
  hitSide: { clip: 'Hit_Reaction', from: 0.03, to: 0.7 },
  /** Posture broken: the first half of the death clip, which sinks to the knees and is held there. */
  broken: { clip: 'Dead', from: 0.02, to: 1.72 },
  /** Finished on the knees, and killed standing. */
  fall: { clip: 'Dead', from: 1.72, to: 2.96 },
  dead: { clip: 'Dead', from: 0.02, to: 2.96 },
  /** A killing or toppling heavy blow throws him. */
  knockdown: { clip: 'Knock_Down', from: 0.2, to: 1.85, lift: 0.3 },
  arise: { clip: 'Arise', from: 0.05, to: 1.7 },
  /** Back up from one knee: after a broken posture, and waking from the ash. */
  rise: { clip: 'Arise', from: 0.92, to: 1.7 },
  kneel: { clip: 'Arise', from: 0.92, to: 0.92 },
  /** The change of mind in the middle of a long fight. */
  shout: { clip: 'Sword_Shout', from: 0.5, to: 3.1 },
} satisfies Record<string, Segment>;

export const ASHBOUND_FADES: Record<string, number> = { move: 0.24, attack: 0.16, chain: 0.12, guardHit: 0.05, recoil: 0.06, hit: 0.05, broken: 0.1, knockdown: 0.07, arise: 0.2, dead: 0.12, rise: 0.25 };

/**
 * How the shield arm is brought between him and Ade. The clips were performed without a shield, so their left arm would
 * leave it facing the sky. Shares are 0 to 1; the hand's place is metres from the middle of the shoulders (left, up, ahead).
 */
export const BRACE = { stance: 0.8, guard: 1, windup: 0.55, strike: 0.15, struck: 0.55, recover: 0.85, run: 0.45, low: [-0.02, -0.3, 0.36], high: [-0.06, -0.1, 0.42], /** Thrown wide by a parry or a broken guard, leaving the chest bare. */ open: [0.52, -0.22, 0.12] } as const;

/** Restrained signs of the Ash. Brightness multiplies the painted fractures only. */
export const CORRUPTION = {
  glow: { calm: 0.8, fight: 1.5, strike: 3.2, broken: 0.45 },
  /** Embers a second from one soldier near the camera, and how far away they are still drawn. */
  embers: { calm: 0.7, fight: 2, range: 16 },
  /** Seconds until the body is on the ground (killed standing, finished on his knees, thrown), how long it lies there, how fast it turns to ash, and the colour of the burning edge. */
  death: { down: [2.0, 0.4, 0.8], lie: 1.1, rate: 0.45, edge: [1, 0.12, 0.05] },
} as const;

/** What a body is made of and which clips it stands, moves, suffers and strikes with. One entry for each kind of Ashbound. */
export interface FoeBody {
  url: string; height: number; modelHeight: number;
  clips: Record<keyof typeof ASHBOUND_CLIPS, Segment> & { wounded?: Segment };
  attacks: Record<string, AttackSegment>;
  weapon?: WeaponId; shield?: WeaponId;
  /** Strips of cloth hung from the hips, hip to hem, by joint number. No clip animates them. */
  skirt: [number, number][];
  /** A heavy body: steps shake the ground, the other hand closes on the haft, and it does not kneel for an ordinary blow. */
  heavy?: boolean;
  /** Painted light in the cracks, as a share of a soldier's. */
  glow?: number;
}
const LEFT = { from: 'mixamorigLeftForeArm', to: 'mixamorigLeftHand', past: 0.11 }, RIGHT = { from: 'mixamorigRightForeArm', to: 'mixamorigRightHand', past: 0.11 }, FOOT = { from: 'mixamorigRightLeg', to: 'mixamorigRightFoot', past: 0.14 };
const KICK = { clip: 'Spartan_Kick', from: 0.02, hold: 0.28, snap: 0.18, hit: 0.47, through: 0.62, to: 1.36, limb: FOOT } as const;

/** Bare hands, performed wide and slow. The clips are Ade's, turned to fit this body by scripts/borrow-clips.mjs. */
const STRAGGLER_ATTACKS: Record<string, AttackSegment> = {
  stragglerJab: { clip: 'Punch_Combo_5', from: 1.02, hold: 1.2, snap: 0.15, hit: 1.34, through: 1.44, to: 1.56, limb: RIGHT, rest: 0.42 },
  stragglerRush: { clip: 'Punch_Combo_5', from: 0.3, hold: 0.62, snap: 0.15, hit: 0.77, through: 0.88, to: 1.1, limb: LEFT },
  stragglerRush2: { clip: 'Punch_Combo_5', from: 1.56, hold: 1.8, snap: 0.14, hit: 1.92, through: 2.03, to: 2.14, limb: RIGHT, rest: 0.45 },
  stragglerKick: KICK,
};
const COMMANDER_ATTACKS: Record<string, AttackSegment> = {
  cmdCut: { clip: 'Right_Hand_Sword_Slash', from: 0.04, hold: 0.37, snap: 0.16, hit: 0.54, through: 0.69, to: 1.25 },
  cmdAnswer: { clip: 'Right_Hand_Sword_Slash', from: 0.16, hold: 0.37, snap: 0.15, hit: 0.54, through: 0.69, to: 1.2 },
  cmdString: { clip: 'Triple_Combo_Attack', from: 0.3, hold: 0.57, snap: 0.14, hit: 0.705, through: 0.82, to: 1.04, aim: 0.22 },
  cmdString2: { clip: 'Triple_Combo_Attack', from: 1.04, hold: 1.3, snap: 0.16, hit: 1.49, through: 1.64, to: 1.92, aim: -0.4 },
  cmdString3: { clip: 'Triple_Combo_Attack', from: 1.92, hold: 2.02, snap: 0.16, hit: 2.17, through: 2.33, to: 3.1, aim: 0.2 },
  cmdKick: KICK,
  cmdJudgment: { clip: 'Sword_Judgment', from: 0.1, hold: 0.6, snap: 0.32, hit: 0.96, through: 1.07, to: 2.2 },
  cmdRise: { clip: 'Charged_Upward_Slash', from: 0.1, hold: 0.8, snap: 0.2, hit: 0.97, through: 1.1, to: 2.4 },
};
/** The hammer falls from above, sweeps up from the right, comes back across, or goes into the ground. */
const BRUTE_ATTACKS: Record<string, AttackSegment> = {
  bruteSweep: { clip: 'Weapon_Combo', from: 0.05, hold: 0.47, snap: 0.17, hit: 0.58, through: 0.73, to: 0.98 },
  bruteSweep2: { clip: 'Weapon_Combo', from: 0.98, hold: 1.19, snap: 0.17, hit: 1.31, through: 1.44, to: 1.7, aim: 0.25 },
  bruteBackhand: { clip: 'Weapon_Combo', from: 0.98, hold: 1.19, snap: 0.18, hit: 1.31, through: 1.44, to: 1.8, aim: 0.25 },
  bruteHammer: { clip: 'Heavy_Hammer_Swing', from: 0.66, hold: 1.28, snap: 0.24, hit: 1.49, through: 1.62, to: 1.83 },
  bruteSlam: { clip: 'Charged_Ground_Slam', from: 0.1, hold: 1.12, snap: 0.46, hit: 1.66, through: 1.77, to: 2.95 },
};
const GENERAL_ATTACKS: Record<string, AttackSegment> = {
  genCut: { clip: 'Weapon_Combo', from: 0.05, hold: 0.47, snap: 0.17, hit: 0.59, through: 0.73, to: 0.97 },
  genCut2: { clip: 'Weapon_Combo', from: 0.98, hold: 1.19, snap: 0.19, hit: 1.34, through: 1.46, to: 1.7, aim: 0.6 },
  genFury: { clip: 'Weapon_Combo', from: 0.05, hold: 0.47, snap: 0.17, hit: 0.59, through: 0.73, to: 0.97 },
  genFury2: { clip: 'Weapon_Combo', from: 0.98, hold: 1.19, snap: 0.19, hit: 1.34, through: 1.46, to: 1.6, aim: 0.6 },
  genFury3: { clip: 'Weapon_Combo', from: 1.6, hold: 2.0, snap: 0.21, hit: 2.17, through: 2.31, to: 3.1 },
  genCleave: { clip: 'Triple_Combo_Attack', from: 1.04, hold: 1.28, snap: 0.2, hit: 1.5, through: 1.65, to: 2.06 },
  genReap: { clip: 'Reaping_Swing', from: 1.98, hold: 2.38, snap: 0.17, hit: 2.52, through: 2.68, to: 3.1 },
  genRise: { clip: 'Charged_Upward_Slash', from: 0.05, hold: 0.8, snap: 0.2, hit: 0.97, through: 1.09, to: 2.4 },
  genWake: { clip: 'Reaping_Swing', from: 1.98, hold: 2.38, snap: 0.17, hit: 2.52, through: 2.68, to: 2.9 },
  genWake2: { clip: 'Triple_Combo_Attack', from: 1.04, hold: 1.28, snap: 0.2, hit: 1.5, through: 1.65, to: 1.84 },
  genWake3: { clip: 'Charged_Ground_Slam', from: 0.1, hold: 1.12, snap: 0.46, hit: 1.66, through: 1.78, to: 2.95 },
  genKick: KICK,
  genJudgment: { clip: 'Sword_Judgment', from: 0.1, hold: 0.62, snap: 0.32, hit: 0.96, through: 1.07, to: 2.1 },
  genSlam: { clip: 'Charged_Ground_Slam', from: 0.1, hold: 1.12, snap: 0.46, hit: 1.66, through: 1.78, to: 2.95 },
  genAnswer: { clip: 'Triple_Combo_Attack', from: 1.2, hold: 1.34, snap: 0.17, hit: 1.5, through: 1.65, to: 2.06 },
};
const SKIRT: [number, number][] = [[15, 10], [21, 16], [27, 22], [33, 28]], HURT = { clip: 'Hit_Reaction', from: 0.03, to: 0.7 } as const;
const HEAVY_CLIPS = {
  broken: ASHBOUND_CLIPS.broken, fall: ASHBOUND_CLIPS.fall, dead: ASHBOUND_CLIPS.dead, knockdown: { ...ASHBOUND_CLIPS.knockdown, lift: 0.15 }, arise: ASHBOUND_CLIPS.arise, rise: ASHBOUND_CLIPS.rise, kneel: ASHBOUND_CLIPS.kneel,
  walk: ASHBOUND_CLIPS.walk, run: ASHBOUND_CLIPS.run,
} as const;

export type AshboundKind = 'straggler' | 'soldier' | 'commander' | 'brute' | 'general';
export const BODIES: Record<AshboundKind, FoeBody> = {
  soldier: { ...ASHBOUND, clips: ASHBOUND_CLIPS, attacks: ASHBOUND_ATTACKS, weapon: 'ashboundBlade', shield: 'fallenSunShield', skirt: SKIRT },
  straggler: {
    ...ASHBOUND, shield: undefined, attacks: STRAGGLER_ATTACKS, skirt: SKIRT, glow: 0.75,
    clips: { ...ASHBOUND_CLIPS, walk: { clip: 'Unsteady_Walk', from: 0, to: 2.9667 }, stance: { clip: 'Punch_Combo', from: 0, to: 0.2 }, guard: { clip: 'Punch_Combo', from: 0, to: 0.16 } },
  },
  commander: { ...ASHBOUND, height: 2.0, clips: { ...ASHBOUND_CLIPS, shout: { clip: 'Sword_Shout', from: 0.5, to: 3.1 } }, attacks: COMMANDER_ATTACKS, weapon: 'ashboundBlade', shield: 'fallenSunShield', skirt: SKIRT, glow: 1.35 },
  brute: {
    url: 'models/private/corrupted-brute.glb', height: 2.4, modelHeight: 2.4, attacks: BRUTE_ATTACKS, weapon: 'ashbreakerMaul', skirt: [], heavy: true,
    clips: { ...HEAVY_CLIPS, idle: { clip: 'Idle', from: 0, to: 4 }, stance: { clip: 'Charged_Ground_Slam', from: 0, to: 0.1 }, guard: { clip: 'Charged_Ground_Slam', from: 0, to: 0.1 }, guardHit: HURT, recoil: { clip: 'Hit_Reaction', from: 0.03, to: 1.3 }, hitFront: HURT, hitSide: HURT, shout: { clip: 'Chest_Pound_Taunt', from: 0.4, to: 3.6 } },
  },
  general: {
    url: 'models/private/hollow-general.glb', height: 2.8, modelHeight: 2.8, attacks: GENERAL_ATTACKS, weapon: 'crownslayer', skirt: [], heavy: true,
    clips: { ...HEAVY_CLIPS, idle: { clip: 'Idle_02', from: 0, to: 1.8667 }, walk: { clip: 'walking_2', from: 0, to: 1.1667 }, stance: { clip: 'Weapon_Combo', from: 3.56, to: 3.66 }, guard: { clip: 'Sword_Parry', from: 0, to: 1.8 }, guardHit: { clip: 'Sword_Parry_Backward', from: 0.02, to: 0.55 }, recoil: { clip: 'Sword_Parry_Backward', from: 0.12, to: 1.2 }, hitFront: { clip: 'Hit_Reaction_to_Waist', from: 0.14, to: 1.2 }, hitSide: { clip: 'Hit_Reaction_to_Waist', from: 0.14, to: 1.2 }, shout: { clip: 'Sword_Shout', from: 0.4, to: 3.4 } },
  },
};
/** Every blow any of them strikes, for the rules and for the baked paths. */
export const FOE_ATTACKS: Record<string, AttackSegment> = Object.assign({}, ...Object.values(BODIES).map((b) => b.attacks));
