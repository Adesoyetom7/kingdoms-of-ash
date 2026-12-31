import type { AttackSegment, Segment } from './heroMotion';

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
