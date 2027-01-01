import type { Arm } from '../config/arsenal';
import type { AttackDef } from '../config/attacks';
import type { AbilityId } from '../config/abilities';
import type { EnemyDef } from '../config/enemies';
import type { Interactable, Spawn, TraversalLink, Vec3 } from '../level/types';

export type StateName =
  | 'scene' | 'move' | 'attack' | 'dodge' | 'block' | 'deflect' | 'heal' | 'interact' | 'traverse'
  | 'aim' | 'takedown' | 'hit' | 'knockdown' | 'arise' | 'jump' | 'ability' | 'guardBreak' | 'recoil' | 'broken' | 'execute' | 'executed'
  | 'dormant' | 'rise' | 'phaseShift' | 'dead';

export interface ActorState {
  name: StateName;
  t: number;
  /** Planned length. Infinity for states that end on a condition. */
  dur: number;
  attack?: AttackDef;
  /** Seconds a chargeable attack has been held at the top of its windup. */
  charge?: number;
  /** A shot asked for before the string was far enough back. */
  wanted?: boolean;
  /** Local-space direction (x right-positive in world yaw frame, z forward) for dodges and hits. */
  dirX?: number; dirZ?: number;
  otherId?: number;
  link?: TraversalLink;
  reverse?: boolean;
  /** The clip a cutscene asks for, and how fast it runs. */
  scene?: string; rate?: number;
  interactable?: Interactable;
  fired?: boolean;
  variant?: number;
  /** Metres an attack will travel to reach its target. */
  travel?: number;
  ability?: AbilityId;
  /** Seconds a blow has waited for the body to turn. */
  held?: number;
}

export type Faction = 'player' | 'ally' | 'enemy';

export interface Actor {
  id: number;
  faction: Faction;
  kind: 'ade' | EnemyDef['kind'];
  name: string;
  pos: Vec3; prev: Vec3;
  yaw: number; prevYaw: number;
  /** Horizontal velocity the actor is steering, plus an impulse that decays (knockback). */
  vx: number; vz: number; vy: number;
  kx: number; kz: number;
  grounded: boolean;
  radius: number; height: number;
  hp: number; maxHp: number;
  posture: number; maxPosture: number;
  sinceHurt: number;
  state: ActorState;
  hitIds: Set<number>;
  collider: number;
  brain?: EnemyBrain;
}

export type EnemyMode = 'idle' | 'patrol' | 'suspicious' | 'alerted' | 'pursuit' | 'positioning' | 'preparing' | 'attacking' | 'guarding' | 'staggered' | 'recovering' | 'returning' | 'dead';

export interface EnemyBrain {
  def: EnemyDef;
  spawn: Spawn;
  mode: EnemyMode;
  modeT: number;
  cooldown: number;
  strafe: number; strafeT: number;
  hasToken: boolean;
  nextAttack: string | null;
  patrolIndex: number; patrolWait: number;
  stunHits: number;
  hardened: number;
  guardStreak: number;
  phase: number; /** He has been brought to the edge of his first life, and must go through what follows it. */ due?: boolean;
  stuck: number;
  /** 0 unaware to 1 certain. Seconds since it last had a clear view of Ade, and where that was. */
  /** Set while a cutscene decides how brightly the Ash shows in him. */ ember?: number; awareness: number; unseen: number; seen: Vec3 | null;
  sees: boolean; seesT: number; /** Hears him, which is not the same as knowing where he is. */ hears?: boolean;
  /** Shield: seconds until it may go up again, seconds it stays up, blows stopped so far, and the last swing it made up its mind about. */
  shieldRest: number; shieldT: number; blocks: number; answered?: ActorState;
  /** Where it was at the last check for being stuck. */
  was?: { x: number; z: number };
  /** Seconds since its last turn to attack. */
  waited: number;
  /** Place in the queue around Ade, 0 nearest. */
  rank: number;
  /** Corners left to walk through: empty is straight ahead, null is no way found. */
  route: Vec3[] | null; routeT: number;
  /** Seconds in which there has been no way to walk to Ade. */
  cutOff?: number;
  /** Set by the training ground: stands where it is, facing Ade, until it is told to act. */
  held?: boolean;
}

/** What a controller (human, bot, replay) asks for this step. Directions are already in world space. */
export interface InputFrame {
  moveX: number; moveZ: number;
  sprint: boolean;
  blockHeld: boolean; heavyHeld: boolean;
  /** Camera heading, used for lock-on selection. */
  lookYaw: number;
  /** The point in the world under the reticle, while a bow is drawn. */
  aim?: Vec3;
  pressed: Partial<Record<ActionName, boolean>>;
}
export type ActionName = 'light' | 'heavy' | 'block' | 'dodge' | 'lock' | 'interact' | 'heal' | 'lockNext' | 'lockPrev' | 'jump' | 'ability' | 'crouch' | 'throw' | 'arm1' | 'arm2' | 'arm3' | 'arm4';

export const emptyInput = (): InputFrame => ({ moveX: 0, moveZ: 0, sprint: false, blockHeld: false, heavyHeld: false, lookYaw: Math.PI, pressed: {} });

/** One-way messages to presentation. The simulation never reads anything back. */
export type SimEvent =
  | { type: 'swing'; actor: number; attack: string; heavy: boolean }
  | { type: 'telegraph'; actor: number; perilous: boolean }
  | { type: 'hit'; attacker: number; target: number; at: Vec3; dirX: number; dirZ: number; damage: number; heavy: boolean; attack: string; /** Which way the blade was travelling, when known. */ cut?: Vec3 }
  | { type: 'blocked'; attacker: number; target: number; at: Vec3; /** Stopped by a shield rather than a blade. */ shield?: boolean }
  | { type: 'parried'; attacker: number; target: number; at: Vec3 }
  | { type: 'crouch'; on: boolean }
  | { type: 'draw'; actor: number } | { type: 'dry' }
  | { type: 'loose'; actor: number; at: Vec3 }
  | { type: 'arrowStuck'; at: Vec3 } | { type: 'arrowTaken'; n: number }
  | { type: 'takedown'; attacker: number; target: number }
  | { type: 'takedownImpact'; attacker: number; target: number; at: Vec3; blade: boolean }
  | { type: 'armed'; arm: Arm }
  | { type: 'guardBreak'; actor: number }
  | { type: 'jump'; actor: number } | { type: 'land'; actor: number; hard: boolean }
  | { type: 'ability'; id: AbilityId; phase: 'start' | 'peak' | 'end' }
  /** A power was asked for too soon: seconds left. */
  | { type: 'notReady'; id: AbilityId; left: number }
  | { type: 'postureBreak'; actor: number; at: Vec3 }
  | { type: 'perfectDodge'; actor: number; /** False when time was bent too recently to bend again. */ slowed: boolean }
  | { type: 'dodge'; actor: number }
  | { type: 'shock'; actor: number; at: Vec3; radius: number }
  | { type: 'executeStart'; attacker: number; target: number }
  | { type: 'executeImpact'; attacker: number; target: number; at: Vec3; final: boolean }
  | { type: 'death'; actor: number; at: Vec3 }
  | { type: 'toppled'; actor: number }
  | { type: 'playerDeath' } | { type: 'respawn' }
  | { type: 'alerted'; actor: number } | { type: 'suspicious'; actor: number }
  | { type: 'phase'; actor: number; at: Vec3 } | { type: 'stage'; actor: number; n: number }
  /** A second life, step by step: he goes down, the Ash runs in, he stands, it bursts out of him. */
  | { type: 'resurrect'; actor: number; at: Vec3; part: 'falls' | 'fills' | 'stands' | 'bursts' }
  | { type: 'heal'; actor: number }
  | { type: 'traverse'; actor: number; kind: 'leap' | 'climb' }
  | { type: 'fell' }
  | { type: 'gate'; phase: 'start' | 'done' }
  | { type: 'checkpoint'; id: string; rest: boolean }
  | { type: 'lore'; id: string }
  | { type: 'say'; lines: string }
  | { type: 'objective'; text: string }
  | { type: 'place'; title: string; subtitle: string }
  | { type: 'hint'; text: string }
  | { type: 'seal'; on: boolean }
  | { type: 'objectiveDone'; text: string }
  | { type: 'barrier'; id: string }
  | { type: 'targetHit'; id: string; at: Vec3; n: number; of: number }
  | { type: 'supply'; heals: number; arrows: number; at: Vec3 }
  | { type: 'stone'; from: Vec3; at: Vec3; time: number } | { type: 'stoneLand'; at: Vec3 }
  | { type: 'text'; id: string }
  | { type: 'end' }
  | { type: 'glow' } | { type: 'surge' }
  | { type: 'cutscene'; id: string; on: boolean; skipped?: boolean };
