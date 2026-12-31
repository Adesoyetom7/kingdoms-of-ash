/**
 * Every feel-related number that is not an attack or an enemy stat lives here.
 * Units: metres, seconds, radians. Attack timings are in attacks.ts, enemy stats in enemies.ts.
 */
export const SIM = {
  step: 1 / 60,
  maxStepsPerFrame: 5,
  gravity: 22,
  maxFall: 26,
} as const;

export const PLAYER = {
  radius: 0.34,
  height: 1.8,
  maxHp: 120,
  maxStamina: 100,
  staminaRegen: 36,
  staminaRegenBlocking: 11,
  staminaRegenDelay: 0.7,

  walkSpeed: 1.7,
  jogSpeed: 4.3,
  sprintSpeed: 6.7,
  lockedSpeed: 3.3,
  blockSpeed: 1.7,
  /** Ade takes about 0.2 s to reach a jog and a little less to stop: heavy, never sluggish. */
  accel: 21,
  decel: 27,
  sprintAccel: 13,
  turnRate: 13,
  sprintTurnRate: 6.5,
  sprintStaminaPerSec: 9,

  /** How long a press is remembered while Ade is committed to something else. */
  inputBuffer: 0.24,

  dodge: {
    duration: 0.62,
    distance: 4.1,
    stepDistance: 2.7,
    invulnFrom: 0.03,
    invulnTo: 0.38,
    /** A strike that lands on the invulnerable frames this early counts as a perfect dodge. */
    perfectWindow: 0.26,
    cancelAt: 0.46,
    stamina: 20,
  },
  parry: {
    window: 0.19,
    /** Tapping block repeatedly shrinks the window, so it has to be timed. */
    spamWindow: 0.07,
    spamInterval: 0.5,
    facing: 1.75,
    postureDamage: 30,
    staminaGain: 18,
    riposteTime: 0.9,
    riposteDamage: 1.35,
    ripostePosture: 1.6,
  },
  focus: {
    /** Reward for a perfect dodge: time slows briefly and the next hits land harder. */
    duration: 2.4,
    slowmo: 0.34,
    slowmoTime: 0.42,
    damage: 1.3,
    posture: 1.7,
  },
  heal: { charges: 3, amount: 55, duration: 1.15, applyAt: 0.72, moveSpeed: 1.1 },
  execution: { range: 2.7, duration: 2.15, impactAt: 0.86, spacing: 1.2, healAmount: 14 },
  fall: { depth: 5.5, damage: 18 },
  softTarget: { range: 4.6, halfAngle: 1.25 },
  hurt: { light: 0.42, heavy: 0.72, knockdown: 1.35, guardBreak: 1.25, invulnAfter: 0.35 },
} as const;

export const LOCK_ON = { range: 16, breakRange: 21, halfAngle: 1.1, autoSwitchRange: 10 } as const;

export const ENEMY_AI = {
  /** How many enemies may be mid-attack at once. The rest circle and wait their turn. */
  attackTokens: 1,
  tokenCooldown: 0.55,
  alertDelay: 0.55,
  postureRegenDelay: 2.2,
  /** After this many hits in one stagger an enemy hardens and answers back. */
  maxStunHits: 3,
  hardenedTime: 1.5,
  callForHelpRadius: 8,
} as const;

export const FEEL = {
  slowmoOnBreak: { scale: 0.3, time: 0.35 },
  slowmoOnParry: { scale: 0.45, time: 0.13 },
  slowmoOnExecute: { scale: 0.22, time: 0.38 },
  slowmoOnFinalBlow: { scale: 0.16, time: 0.9 },
  parryHitstop: 0.1,
  blockHitstop: 0.045,
} as const;

export const CAMERA = {
  fov: 52,
  sprintFov: 58,
  distance: 3.15,
  lockDistance: 3.9,
  height: 1.52,
  shoulder: 0.58,
  lockShoulder: 0.85,
  /** Swings the view across Ade in a duel so the opponent is never hidden behind them (radians). */
  lockAngle: 0.24,
  minPitch: -0.75,
  maxPitch: 1.05,
  sensitivity: 0.0023,
  padSensitivity: 2.9,
  followLag: 14,
  verticalLag: 7,
  /** Fast in so walls never clip, slow out so the camera does not pop. */
  collisionIn: 30,
  collisionOut: 3.2,
  collisionRadius: 0.22,
  lockTurn: 7.5,
  lockPitch: 0.2,
  shakeDecay: 7,
} as const;
