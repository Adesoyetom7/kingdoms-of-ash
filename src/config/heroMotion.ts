/**
 * Which part of which clip in ade_exile_animated_v2.glb plays for each thing Ade does. Times are seconds in the source clip,
 * read off by looking at every clip frame by frame with /clips.html. Gameplay timing stays in attacks.ts: a segment is
 * stretched so that its strike meets the gameplay strike.
 *
 * This file has no imports, so Node tools can read it. After changing an attack segment, run `npm run bake:blade`:
 * hits are tested against the path the blade really takes through these segments.
 */
export interface Segment { clip: string; from: number; to: number; mirror?: boolean; /** Turns the performance (radians, + is left) when it was not aimed straight ahead. */ aim?: number; /** Share of any height above standing to keep, for throws that fly higher than the blow deserves. */ lift?: number }
export interface AttackSegment extends Segment {
  /** The blade enters and leaves the space in front of Ade. */
  hit: number; through: number;
  /** Where the clip waits just before the strike, for a blow that can be held back. */
  hold?: number;
  /** Seconds from that pause to the strike. */
  snap?: number;
  /** A short piece of another clip shown first, until this many seconds before the strike. */
  lead?: Segment & { until: number };
  /** Seconds after the strike when he goes back to his stance, for a clip that runs on into another blow. */
  rest?: number;
  /** A blow struck with the body instead of a blade: the two joints whose line strikes, and how far past the second the fist or sole reaches. */
  limb?: { from: string; to: string; past: number };
}
const LEFT = { from: 'mixamorigLeftForeArm', to: 'mixamorigLeftHand', past: 0.11 }, RIGHT = { from: 'mixamorigRightForeArm', to: 'mixamorigRightHand', past: 0.11 }, FOOT = { from: 'mixamorigRightLeg', to: 'mixamorigRightFoot', past: 0.12 };

/** Centimetre-true height of the model against the height wanted in the game. */
export const HERO = { height: 1.85, modelHeight: 1.9, url: 'models/private/ade-exile-v2.glb', /** Version 1, kept as a backup. It has no bow, crouch or fist clips. */ backup: 'models/private/ade-exile.glb' } as const;

export const ATTACK_CLIPS: Record<string, AttackSegment> = {
  // Light chain: the single slash flows into the three blows of the combo clip, cut free of its long recovery.
  light1: { clip: 'Right_Hand_Sword_Slash', from: 0.36, hit: 0.54, through: 0.69, to: 1.04 },
  light2: { clip: 'Triple_Combo_Attack', from: 0.56, hit: 0.705, through: 0.82, to: 1.04, aim: 0.22 },
  light3: { clip: 'Triple_Combo_Attack', from: 1.28, hit: 1.49, through: 1.64, to: 1.92, aim: -0.4 },
  light4: { clip: 'Triple_Combo_Attack', from: 1.92, hit: 2.17, through: 2.33, to: 2.72, aim: 0.2 },
  // Reaping_Swing holds four cuts after a two second rise from one knee. Two of them are the heavies.
  heavy: { clip: 'Reaping_Swing', from: 2.16, hold: 2.36, hit: 2.52, through: 2.68, to: 3.0, aim: -0.25 },
  heavyBranch: { clip: 'Reaping_Swing', from: 3.66, hit: 4.04, through: 4.26, to: 4.66 },
  riposte: { clip: 'Reaping_Swing', from: 3.04, hit: 3.2, through: 3.34, to: 3.74, aim: 0.2 },
  lunge: { clip: 'Attack', from: 0.84, hit: 1.035, through: 1.13, to: 1.5, aim: -0.62 },
  judgment: { clip: 'Sword_Judgment', from: 0.48, hit: 0.97, through: 1.07, to: 1.95 },
  // The same rising cut as the heavy, held back a little longer while the gold gathers.
  wrath: { clip: 'Reaping_Swing', from: 2.16, hold: 2.36, snap: 0.12, hit: 2.52, through: 2.68, to: 3.0, aim: -0.25 },
  // Dodge_and_Counter was performed bare-handed, so its punch cannot cut. Its weave under the blow opens the counter instead.
  counter: { clip: 'Triple_Combo_Attack', from: 0.6, hit: 0.705, through: 0.82, to: 1.06, aim: 0.22, lead: { clip: 'Dodge_and_Counter', from: 1.72, to: 2.0, until: 0.13 } },
  // Bare hands. Punch_Combo_5 keeps its feet planted and alternates left and right, so it is the chain. The uppercut is from Punch_Combo_4.
  punch1: { clip: 'Punch_Combo_5', from: 0.62, hit: 0.79, through: 0.86, to: 1.1, limb: LEFT },
  punch2: { clip: 'Punch_Combo_5', from: 1.16, hit: 1.35, through: 1.44, to: 1.58, limb: RIGHT },
  punch3: { clip: 'Punch_Combo_5', from: 1.55, hit: 1.67, through: 1.76, to: 1.87, limb: LEFT },
  punch4: { clip: 'Punch_Combo_4', from: 1.44, hit: 1.68, through: 1.8, to: 2.36, limb: RIGHT },
  kick: { clip: 'Spartan_Kick', from: 0.02, hit: 0.47, through: 0.62, to: 1.2, limb: FOOT },
  kickRun: { clip: 'Spartan_Kick', from: 0.2, hit: 0.47, through: 0.64, to: 1.2, limb: FOOT },
  punchHard: { clip: 'Punch_Combo_5', from: 1.84, hit: 1.94, through: 2.05, to: 2.6, limb: RIGHT },
  punchCounter: { clip: 'Punch_Combo_5', from: 1.22, hit: 1.35, through: 1.44, to: 1.6, limb: RIGHT, lead: { clip: 'Dodge_and_Counter', from: 1.7, to: 1.98, until: 0.14 } },
};

export const STATE_CLIPS = {
  /**
   * The clip stands turned 40 to 80 degrees away from the way he faces and keeps swaying round, which twisted his hips every time he stopped or
   * set off. Only its quiet half second is used, breathing to and fro, and `aim` squares it up. The stances and the crouch are turned in the same way.
   */
  idle: { clip: 'Idle', from: 0, to: 0.5, aim: 0.62 },
  /** The first quarter second is a still, low guard. The turn that follows is left out: the controller does the turning. */
  stance: { clip: 'Sword_and_Shield_Alert_Turn_Left', from: 0, to: 0.24, aim: 0.35 },
  walk: { clip: 'Walking', from: 0, to: 1.0333 },
  run: { clip: 'Running', from: 0, to: 0.6333 },
  wounded: { clip: 'Unsteady_Walk', from: 0, to: 2.9667 },
  /** Sword_Parry is a held guard with no strike in it, so it is the guard. The deflection itself is Sword_Parry_Backward. */
  guard: { clip: 'Sword_Parry', from: 0, to: 1.8, aim: 0.25 },
  guardHit: { clip: 'Sword_Parry_Backward', from: 0.02, to: 0.2 },
  deflect: { clip: 'Sword_Parry_Backward', from: 0.17, to: 0.5 },
  roll: { clip: 'Roll_Dodge', from: 0.52, to: 1.76 },
  step: { clip: 'Quick_Step_and_Spin_Dodge', from: 0.14, to: 0.6 },
  sway: { clip: 'Stand_Dodge', from: 0.18, to: 0.95 },
  hitFront: { clip: 'Hit_Reaction_1', from: 0.05, to: 0.7 },
  hitSide: { clip: 'Hit_Reaction', from: 0.03, to: 0.66 },
  hitHeavy: { clip: 'Hit_Reaction_to_Waist', from: 0.14, to: 1.2 },
  knockdown: { clip: 'Knock_Down', from: 0.2, to: 1.8, lift: 0.3 },
  arise: { clip: 'Arise', from: 0.05, to: 1.6 },
  guardBreak: { clip: 'Dead', from: 0.02, to: 1.05 },
  dead: { clip: 'Dead', from: 0.02, to: 2.96 },
  jump: { clip: 'Basic_Jump', from: 1.68, to: 2.36 },
  leap: { clip: 'Basic_Jump', from: 1.5, to: 2.62 },
  landRun: { clip: 'Jump_Run', from: 0.05, to: 0.5 },
  grab: { clip: 'Jump_and_Grab_Wall', from: 0.24, to: 0.86 },
  climb: { clip: 'climbing_up_wall', from: 0.2, to: 1.98 },
  drop: { clip: 'Jumping_Down', from: 0.85, to: 1.95 },
  kneel: { clip: 'Reaping_Swing', from: 0, to: 0.35 },
  rise: { clip: 'Reaping_Swing', from: 0.35, to: 1.45 },
  shout: { clip: 'Sword_Shout', from: 0.3, to: 3.1 },
  /** Hands up and loose, the way he stands when he has nothing in them. */
  fistStance: { clip: 'Punch_Combo', from: 0, to: 0.2, aim: 0.3 }, fistGuard: { clip: 'Punch_Combo', from: 0, to: 0.16, aim: 0.3 },
  crouchIdle: { clip: 'CrouchLookAroundBow', from: 0, to: 4, aim: 0.5 }, crouchWalk: { clip: 'Cautious_Crouch_Walk_Forward', from: 0, to: 1 }, crouchLeft: { clip: 'Cautious_Crouch_Walk_Left', from: 0, to: 1 },
  /** The bow. He stands side on, so the arrow in these clips points about a right angle to his left and `aim` turns it forward again. */
  bowNock: { clip: 'Archery_Shot_1', from: 0.3, to: 1.0, aim: -1.65 }, bowHold: { clip: 'Archery_Shot_2', from: 0, to: 1, aim: -1.65 }, bowLoose: { clip: 'Archery_Shot_3', from: 0.14, to: 0.5, aim: -1.65 }, bowWalk: { clip: 'Walk_Forward_with_Bow_Aimed', from: 0, to: 1, aim: -0.15 },
  finisherFists: { clip: 'Punch_Combo_4', from: 1.28, to: 2.5 }, takedownFists: { clip: 'Punch_Combo_5', from: 1.16, to: 2.3 }, takedownBlade: { clip: 'Attack', from: 0.55, to: 1.95, aim: -0.62 },
  pickUp: { clip: 'Male_Bend_Over_Pick_Up', from: 0.5, to: 3.1 },
  wake: { clip: 'Wake_Up_and_Look_Up', from: 0, to: 3.5 },
  /** Drawing the sword out of the stone and holding it up to look at. */
  claim: { clip: 'Reaping_Swing', from: 0.35, to: 1.45 },
  victory: { clip: 'victory', from: 0, to: 8.5 },
  finisher: { clip: 'Attack', from: 0.22, to: 2.3, aim: -0.62 },
  finisherGreat: { clip: 'Sword_Judgment', from: 0.3, to: 2.2 },
} satisfies Record<string, Segment>;
/** Where the blade lands in the two finishers. */
export const FINISHER_HIT = { finisher: 1.08, finisherGreat: 1.0, finisherFists: 1.72, takedownFists: 1.38, takedownBlade: 1.06 } as const;

/** A frame with the fingers properly closed on the hilt, and how the sword is carried when no enemy is near: direction of the blade in Ade's own space (left, up, ahead), and the most the wrist may turn. */
export const GRIP: Segment = { clip: 'Right_Hand_Sword_Slash', from: 0.6, to: 0.6 };
/**
 * The sword arm out of a fight. The clips were performed empty-handed, so the sword is fitted to the arm and never the arm to the sword.
 * At a walk the hand hangs and the point looks ahead and down: `blade` in Ade's own frame (x to his left, y up, z ahead). At a run the
 * arm keeps the swing it was performed with, `swing` of it, about `rest` (from the shoulder), and the blade rides in the fist the way a
 * held thing does: `open` radians from the forearm, upward, leaning `out` from the body, and steadied towards `blade` by the share `steady`. Nothing bends a wrist past `wrist`.
 */
export const CARRY = { walk: { blade: [-0.3, -0.72, 0.62] }, run: { swing: 0.62, rest: [-0.13, -0.4, 0.1], open: 1.2, out: 0.42, blade: [-0.34, 0.42, 0.84], steady: 0.5 }, wrist: [0.8, 1.75] } as const;

/** Seconds to blend into each thing. Defence answers fastest. */
export const FADES: Record<string, number> = {
  move: 0.22, attack: 0.1, chain: 0.13, dodge: 0.08, block: 0.11, deflect: 0.045, hit: 0.05, knockdown: 0.07, arise: 0.22, guardBreak: 0.07, jump: 0.1, traverse: 0.12, execute: 0.16, dead: 0.12, heal: 0.2, interact: 0.3, ability: 0.25,
};

/**
 * Measured from the clips: ground covered by one full cycle, and where in the clip the left foot is when the shared cycle is at 0. Every
 * gait then puts the left foot down at the same moment, so any may be mixed with any other. `back` is the same for a walk read backwards.
 */
export const GAIT = {
  walk: { stride: 1.79, lead: 0.18, back: 0.8 }, run: { stride: 3.5, lead: 0.22 }, wounded: { stride: 2.65 }, crouch: { stride: 2.17, lead: 0.28, back: 0.69 }, bow: { lead: 0.28 },
  /** True sidesteps, from the cautious walk to the left: to his left, and mirrored to his right. Standing, the hips ride `rise` metres higher than in the clip. */
  side: { stride: 1.74, lead: [0.18, 0.6], rise: 0.07 },
  /** Cycles per second wanted at each gait. The legs' reach is adjusted to fit the real ground speed, which is what stops skating. */
  cadence: { walk: 0.97, run: 1.42, crouch: 1, side: 1 },
  /** Seconds to change between stepping forward, sideways and back, and where the cycle waits while he stands. */
  change: 0.16, start: 0.31,
} as const;
/** Feet. Standing still, a foot that is `far` metres or `twist` radians from where it belongs is lifted and put there, one foot at a time; it never slides. */
export const FOOTING = { far: 0.1, twist: 0.5, time: 0.2, lift: 0.045, /** Straightest a planted leg may be, as a share of its length, and the most the hips sink to allow it. */ straight: 0.992, sink: 0.07, /** Least room between one foot and the other. */ apart: 0.15 } as const;
