import type { AttackDef } from '../config/attacks';
import type { AbilityId } from '../config/abilities';
import type { EnemyDef } from '../config/enemies';
import type { Interactable, Spawn, TraversalLink, Vec3 } from '../level/types';

export type StateName =
  | 'move' | 'attack' | 'dodge' | 'block' | 'deflect' | 'heal' | 'interact' | 'traverse'
  | 'hit' | 'knockdown' | 'arise' | 'jump' | 'ability' | 'guardBreak' | 'recoil' | 'broken' | 'execute' | 'executed'
  | 'dormant' | 'rise' | 'phaseShift' | 'dead';

export interface ActorState {
  name: StateName;
  t: number;
  /** Planned length. Infinity for states that end on a condition. */
  dur: number;
  attack?: AttackDef;
  /** Seconds a chargeable attack has been held at the top of its windup. */
  charge?: number;
  /** Local-space direction (x right-positive in world yaw frame, z forward) for dodges and hits. */
  dirX?: number; dirZ?: number;
  otherId?: number;
  link?: TraversalLink;
  reverse?: boolean;
  interactable?: Interactable;
  fired?: boolean;
  variant?: number;
  /** Metres an attack will travel to reach its target. */
  travel?: number;
  ability?: AbilityId;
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

export interface EnemyBrain {
  def: EnemyDef;
  spawn: Spawn;
  mode: 'idle' | 'alert' | 'combat' | 'return';
  modeT: number;
  cooldown: number;
  strafe: number; strafeT: number;
  hasToken: boolean;
  nextAttack: string | null;
  patrolIndex: number; patrolWait: number;
  stunHits: number;
  hardened: number;
  guardStreak: number;
  phase: number;
  stuck: number;
  /** Set by the training ground: stands where it is, facing Ade, until it is told to act. */
  held?: boolean;
}

/** What a controller (human, bot, replay) asks for this step. Directions are already in world space. */
export interface InputFrame {
  moveX: number; moveZ: number;
  sprint: boolean; walk: boolean;
  blockHeld: boolean; heavyHeld: boolean;
  /** Camera heading, used for lock-on selection. */
  lookYaw: number;
  pressed: Partial<Record<ActionName, boolean>>;
}
export type ActionName = 'light' | 'heavy' | 'block' | 'dodge' | 'lock' | 'interact' | 'heal' | 'lockNext' | 'lockPrev' | 'jump' | 'ability';

export const emptyInput = (): InputFrame => ({ moveX: 0, moveZ: 0, sprint: false, walk: false, blockHeld: false, heavyHeld: false, lookYaw: Math.PI, pressed: {} });

/** One-way messages to presentation. The simulation never reads anything back. */
export type SimEvent =
  | { type: 'swing'; actor: number; attack: string; heavy: boolean }
  | { type: 'telegraph'; actor: number; perilous: boolean }
  | { type: 'hit'; attacker: number; target: number; at: Vec3; dirX: number; dirZ: number; damage: number; heavy: boolean; attack: string; /** Which way the blade was travelling, when known. */ cut?: Vec3 }
  | { type: 'blocked'; attacker: number; target: number; at: Vec3 }
  | { type: 'parried'; attacker: number; target: number; at: Vec3 }
  | { type: 'guardBreak'; actor: number }
  | { type: 'jump'; actor: number } | { type: 'land'; actor: number; hard: boolean }
  | { type: 'ability'; id: AbilityId; phase: 'start' | 'peak' | 'end' }
  | { type: 'postureBreak'; actor: number; at: Vec3 }
  | { type: 'perfectDodge'; actor: number; /** False when time was bent too recently to bend again. */ slowed: boolean }
  | { type: 'dodge'; actor: number }
  | { type: 'shock'; actor: number; at: Vec3; radius: number }
  | { type: 'executeStart'; attacker: number; target: number }
  | { type: 'executeImpact'; attacker: number; target: number; at: Vec3; final: boolean }
  | { type: 'death'; actor: number; at: Vec3 }
  | { type: 'playerDeath' } | { type: 'respawn' }
  | { type: 'alerted'; actor: number }
  | { type: 'phase'; actor: number; at: Vec3 }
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
  | { type: 'cutscene'; id: string; on: boolean }
  | { type: 'victory' };
