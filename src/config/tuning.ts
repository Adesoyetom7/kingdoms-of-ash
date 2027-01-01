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
  height: 1.85,
  maxHp: 250,
  /** Share of every blow that his armour takes. */
  armour: 0.2,
  maxStamina: 150,
  staminaRegen: 46,
  staminaRegenBlocking: 11,
  staminaRegenDelay: 0.7,

  /**
   * Walking is how Ade moves. Holding Shift makes him run, and a raised guard, a drawn bow or a crouch slow him down.
   * `combatSpeed` is the quick, squared-up step he takes on his own whenever a foe is close. Each speed is one the clip was
   * performed at or near, which is what keeps the feet on the ground.
   */
  walkSpeed: 1.75,
  runSpeed: 5.0,
  combatSpeed: 2.7,
  blockSpeed: 1.6,
  crouchSpeed: 1.6,
  aimSpeed: 1.35,
  /** Metres a second gained and lost each second: walking, running, and in a fight, where the feet must answer at once. */
  accel: { walk: 9, run: 11, combat: 26 },
  decel: { walk: 12, run: 13, combat: 30 },
  turnRate: { walk: 8, run: 6.5, combat: 13 },
  /** Running is free on the road. In a fight it costs this much a second. */
  runStaminaPerSec: 9,
  /** A foe this near is faced while he moves without running. */
  faceWithin: 5,

  /** How long a press is remembered while Ade is committed to something else. */
  inputBuffer: 0.3,

  dodge: {
    /** Forward roll, quick sidestep, and backward sway. `cancelAt` is when the next action may begin. */
    roll: { duration: 0.72, distance: 4.2, cancelAt: 0.48, invulnTo: 0.44 },
    step: { duration: 0.48, distance: 2.7, cancelAt: 0.3, invulnTo: 0.34 },
    back: { duration: 0.5, distance: 2.5, cancelAt: 0.32, invulnTo: 0.34 },
    invulnFrom: 0.03,
    /** A strike that lands on the invulnerable frames this early counts as a perfect dodge. */
    perfectWindow: 0.26,
    /** After a perfect dodge the counterattack may begin this early. */
    perfectCancelAt: 0.24,
    stamina: 22,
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
    /** A light attack inside that time becomes the riposte. Any other attack gains this much instead. */
    riposteDamage: 1.35,
    ripostePosture: 1.6,
  },
  focus: {
    /** Reward for a perfect dodge: time slows briefly and the next hits land harder. */
    duration: 2.4,
    /** Seconds in which a light attack becomes the counterattack. */
    counterTime: 1.3,
    damage: 1.3,
    posture: 1.7,
  },
  /** What the ancestors give him at the shrine, once and for good. These replace maxHp and maxStamina; nothing is ever added to them. */
  blessing: { maxHp: 300, maxStamina: 180 },
  heal: { charges: 3, /** With what he finds on the way. */ most: 5, amount: 75, duration: 1.15, applyAt: 0.72, moveSpeed: 1.1 },
  execution: { range: 2.7, duration: 2.15, impactAt: 0.86, spacing: 1.2, healAmount: 25 },
  fall: { depth: 5.5, damage: 18 },
  /** `arise` is the climb back to the feet. A dodge can cut it short. */
  hurt: { light: 0.42, heavy: 0.72, knockdown: 1.2, arise: 0.95, ariseCancelAt: 0.3, guardBreak: 1.25, invulnAfter: 0.55, /** Seconds after being thrown or badly struck in which no one starts a new attack. */ mercy: { heavy: 0.9, down: 2.6 } },
  jump: { speed: 6.3, stamina: 8, airControl: 7, landing: 0.2 },
  /** Marked climbs and leaps, and how a jump treats a wall. `clears`: the highest thing a jump may pass over. `tooClose`: with a wall this near there is no jump. `steep`: ground tilted more than this (cosine) cannot be stood on. */
  traverse: { leap: 0.95, climb: 1.55, drop: 0.75, walk: 2.6, turn: 11, align: 0.8, facing: 1.1, clears: 0.75, tooClose: 0.55, steep: 0.6, slide: 3.6 },
  /** The blade's real path decides hits. This only catches a foe standing inside the swing, closer than the blade can cut. */
  closeAssist: { distance: 0.75, halfAngle: 1.0 },
  /** Distance between Ade and an ordinary foe's centre at which blows land best. Lunges aim for it. */
  strikeDistance: 1.15,
  /** Below this share of health Ade walks and stands wounded. Running, dodging and fighting are not affected. */
  wounded: 0.25,
} as const;

/**
 * Soft targeting: who the next blow is meant for, chosen without a key. Lowest score wins.
 * `distance` is per metre and `view` and `stick` per radian away from where the player looks and pushes.
 */
export const AIM = {
  range: 7.5, breakRange: 10, height: 2.2,
  score: { distance: 1, view: 1.5, stick: 3, threat: 1.6, swinging: 1.2, unaware: 2.5, current: 1.3 },
  /** Seconds between looks, seconds out of sight before letting go, seconds a hand-picked target is kept. */
  every: 0.1, lose: 0.7, keep: 3,
  /** Blows turn to a foe this close on any side, and this far only when the player looks or pushes that way. */
  strike: 3.6, strikeAhead: 5.6, ahead: 1.0,
  /** A foe who has not noticed Ade is only struck at when it is where the player looks or pushes. */
  turn: [11, 17], wait: { angle: 1.1, most: 0.13 },
  squareUp: 4.5, squareUpTurn: 5,
  /** The camera leaves the target alone inside `free` radians of centre and drifts to it outside. The mouse always wins. */
  camera: { free: 0.5, rate: 1.7, striking: 2.6, rest: 0.7, back: 0.45 },
} as const;

export const LOCK_ON = { range: 16, breakRange: 21, halfAngle: 1.1, autoSwitchRange: 10 } as const;

/** What gives Ade away. Hearing is a share of the enemy's own `hearing`; sight is a share of its `sight` and of how fast it becomes sure. */
export const STEALTH = {
  noise: { run: 2.1, walk: 1, crouch: 0.3, still: 0.3, fight: 2.4 },
  /** Crouched: seen from less far away and made out more slowly. */
  crouch: { sight: 0.68, notice: 0.5 }, walk: { notice: 0.8 },
  /** Crouched in cover he cannot be seen at all from further than this. */
  cover: 2.4,
  /** A sound alone makes them wonder and turn. Only eyes make them sure. */
  heard: 0.62,
} as const;

export const ENEMY_AI = {
  /** Suspicion runs from 0 to 1. Past `suspicious` it stops and looks; at 1 it is certain. */
  suspicious: 0.3, forget: 0.3,
  /** Seconds it stands and looks before walking over, and how long it searches there. */
  look: 1.1, search: 3.5,
  alertDelay: 0.55,
  postureRegenDelay: 2.2,
  /** After this many hits in one stagger an enemy hardens and answers back. */
  maxStunHits: 3,
  hardenedTime: 1.5,
  /** Seconds before a blow can rock a captain, a brute or the General a second time. */
  firm: 4.5,
  callForHelpRadius: 9,
} as const;

/** How several enemies share one fight. */
export const GROUP = {
  /** Attack tokens by number of enemies in the fight (0, 1, 2, ...). Only a holder may attack. */
  tokens: [0, 1, 2, 2, 2, 2],
  /** Rest after an attacker finishes, and the least time between two attacks starting when two tokens are out. */
  rest: 0.35, stagger: 1.1,
  /** A holder that cannot reach Ade within this many seconds gives the token up. */
  patience: 3.5,
  /** Enemies nearer than this steer apart. Beyond the first `inner`, those waiting stand `outer` metres further back. */
  spacing: 1.7, inner: 2, outer: 1.5,
  /** Metres added to the distance of an enemy Ade cannot see when choosing who attacks next. */
  unseen: 2.5,
  /** Metres taken off for each second an enemy has waited for a turn, so the same one does not always go first. */
  waited: 0.45,
} as const;

/** Finding a way round things. `cell` is the size of the grid in metres, `nodes` the most it will search, `again` seconds between searches. */
export const NAV = { cell: 0.5, nodes: 1600, again: 0.4, step: 0.6 } as const;

/** Every change to the speed of time, in one table. sim/timeDilation.ts is the only code that applies them. */
export const TIME = {
  parry: { scale: 0.45, time: 0.13 },
  postureBreak: { scale: 0.3, time: 0.35 },
  kill: { scale: 0.4, time: 0.16 },
  execute: { scale: 0.22, time: 0.38 },
  finalBlow: { scale: 0.16, time: 0.9 },
  death: { scale: 0.3, time: 0.8 },
  wrath: { scale: 0.4, time: 0.2 },
  /** Seconds the world holds still on contact. Attacks carry their own value. */
  hold: { parry: 0.1, block: 0.045, execute: 0.14 },
  /** Perfect dodge: enemies slow to `world` while Ade keeps moving at full speed. `rest` stops it being chained. */
  bend: { world: 0.2, time: 1.0, easeIn: 0.06, easeOut: 0.35, rest: 3.5 },
} as const;

/** A stone thrown to draw a guard away: how far it flies, how far it is heard, and seconds before the next. */
export const STONE = { range: 12, heard: 9.5, rest: 1.6, speed: 15 } as const;
/** Enemies further off than this, who know nothing of Ade, are not thought about at all. */
export const SLEEP = 72;

/** Over the shoulder while a bow is drawn. */
export const AIM_VIEW = { distance: 1.72, shoulder: 0.56, height: 1.58, fov: 43, sensitivity: 0.62, near: 1.1, far: 90 } as const;
/** How far the camera comes down with him when he crouches. */
export const LOW_VIEW = { drop: 0.42, distance: 2.75 } as const;

export const CAMERA = {
  fov: 52,
  sprintFov: 56,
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
