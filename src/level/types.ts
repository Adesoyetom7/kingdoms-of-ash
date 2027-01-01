import type { Arm } from '../config/arsenal';
import type { EnemyKind } from '../config/enemies';
import type { AssetId } from '../config/environment';

export interface Vec3 { x: number; y: number; z: number }

/** Modular kit pieces. Colliders come from colliders.ts, meshes from render/world/kit.ts, both from this data. */
export type Structure =
  /** An official asset from config/environment.ts. `variant` picks a broken form of it, `lying` lays a fallen piece along `yaw`, `sunk` buries its foot, `lean` tips it over sideways. */
  | { kind: 'asset'; id: AssetId; x: number; z: number; yaw: number; scale: number; variant?: string; mirror?: boolean; lying?: boolean; lean?: number; sunk?: number; y?: number; /** Lighter or darker than the rest, around 1. */ tone?: number; /** A brazier nobody has lit. */ cold?: boolean }
  /** The light of the throne hall behind its doorway. */
  | { kind: 'glow'; x: number; z: number; w: number; h: number }
  /** An unseen edge of play. It stops feet, not the camera. */
  | { kind: 'bound'; x: number; z: number; yaw: number; len: number; h: number }
  | { kind: 'house'; x: number; z: number; yaw: number; r: number; h: number; ruin: number; roof: 'whole' | 'burnt' | 'none' }
  | { kind: 'wall'; x: number; z: number; yaw: number; len: number; h: number; thick: number; ruin: number; crest?: boolean; y?: number }
  | { kind: 'tower'; x: number; z: number; r: number; h: number; broken: boolean }
  | { kind: 'pillar'; x: number; z: number; r: number; h: number; broken: boolean }
  | { kind: 'stele'; x: number; z: number; yaw: number; h: number; lean: number }
  | { kind: 'rubble'; x: number; z: number; r: number }
  | { kind: 'tree'; x: number; z: number; h: number; r: number }
  | { kind: 'cart'; x: number; z: number; yaw: number }
  | { kind: 'pots'; x: number; z: number; n: number }
  | { kind: 'spears'; x: number; z: number; n: number }
  | { kind: 'banner'; x: number; z: number; yaw: number; h: number; y?: number }
  | { kind: 'ashfolk'; x: number; z: number; yaw: number; pose: 'kneel' | 'shield' | 'reach' | 'cower' | 'stand' }
  | { kind: 'block'; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }
  | { kind: 'brazier'; x: number; z: number; lit: boolean }
  | { kind: 'fire'; x: number; z: number; size: number }
  | { kind: 'corruption'; x: number; z: number; r: number }
  | { kind: 'throne'; x: number; z: number }
  /** Pointed arch in a stretch of wall. `y` sets the foot when it does not stand on the ground. */
  | { kind: 'arch'; x: number; z: number; yaw: number; span: number; pier: number; h: number; thick: number; ruin: number; y?: number; glow?: boolean }
  | { kind: 'stall'; x: number; z: number; yaw: number; w: number }
  | { kind: 'drape'; x: number; z: number; yaw: number; len: number; h: number }
  | { kind: 'stairs'; x: number; z: number; w: number; n: number; run: number };

export type StructureOf<K extends Structure['kind']> = Extract<Structure, { kind: K }>;

export interface Spawn {
  id: string;
  kind: EnemyKind;
  x: number; z: number; yaw: number;
  behaviour: 'idle' | 'patrol' | 'kneel';
  patrol?: [number, number][];
  /** Health, when this one is not like the rest. */
  hp?: number;
}

export interface Interactable {
  id: string;
  kind: 'shrine' | 'lore' | 'winch' | 'pickup' | 'altar';
  x: number; z: number; radius: number;
  prompt: string;
  loreId?: string;
  /** Height, when it does not lie on the ground, and which way it lies. */
  y?: number; yaw?: number;
  /** What a pickup or the altar puts in his hands. */
  gives?: Arm;
  /** A spawn whose body this lies beside. It cannot be taken while that one stands. */
  from?: string;
  /** Said and set when it is taken. */
  then?: TriggerAction[];
}

/** A hand-placed traversal move. Going the other way is always allowed. */
export interface TraversalLink {
  id: string;
  kind: 'leap' | 'climb';
  from: Vec3; to: Vec3;
  prompt: string; promptBack: string;
}

export type TriggerAction =
  | { type: 'say'; lines: string }
  | { type: 'objective'; text: string }
  | { type: 'place'; title: string; subtitle: string }
  | { type: 'checkpoint'; id: string }
  | { type: 'cutscene'; id: string }
  | { type: 'hint'; text: string }
  /** The gold waking in the Oathkeeper, then breaking out of it; and the corruption across the way burning off. */
  | { type: 'glow' } | { type: 'surge' } | { type: 'ward' };

export interface Trigger {
  id: string;
  minX: number; maxX: number; minZ: number; maxZ: number;
  actions: TriggerAction[];
}

export interface Checkpoint { id: string; x: number; z: number; yaw: number }

/** `mood`: a light of its own, from SCENE_MOODS. `in` and `out`: seconds of coming up from black and going down to it. `even`: the camera moves at one speed instead of easing. */
export interface CameraShot { from: Vec3; to?: Vec3; look: Vec3; lookTo?: Vec3; duration: number; fov?: number; mood?: string; in?: number; out?: number; even?: boolean }
/**
 * What someone does at a moment of a cutscene. Without `who` it is Ade: he stands somewhere, plays one of his own clips, or walks (1) the way he faces, running if `run`.
 * With `who` it is the soldier of that spawn, lent to the scene and back at his post when it ends: `walk` is his speed in metres a second.
 */
export interface SceneAct { at: number; who?: string; x?: number; z?: number; yaw?: number; /** The floor's height, where it is well above the ground. */ y?: number; clip?: string; rate?: number; walk?: number; run?: boolean; /** On one knee. */ kneel?: boolean; /** Gets up, awake. */ rise?: boolean; /** Back to his post. */ home?: boolean; /** Shield up, eyes lit. */ armed?: boolean; /** How brightly the Ash shows in him. 0 is a living man. */ ember?: number }
export interface Cutscene {
  id: string; shots: CameraShot[]; lines?: string; wakes?: string; nameCard?: string;
  acts?: SceneAct[];
  /** Words and cards, by the second. */
  cues?: (TriggerAction & { at: number })[];
  /** Where Ade is when it is over, watched or skipped. */
  leave?: { x: number; z: number; yaw: number };
}

export interface LevelDef {
  id: string;
  structures: Structure[];
  spawns: Spawn[];
  interactables: Interactable[];
  links: TraversalLink[];
  triggers: Trigger[];
  checkpoints: Checkpoint[];
  cutscenes: Cutscene[];
  gate: { x: number; z: number; width: number; height: number; openTime: number };
  arena: { x: number; z: number; r: number; sealZ: number; sealHalfWidth: number };
  start: string;
  /** A wall of corruption across the way, burned off for good when the named thing is taken. */
  ward?: { x: number; y: number; z: number; w: number; h: number; opens: string };
  /** Weapons owned from the first moment. The story starts with none. */
  loadout?: Arm[];
  /** Places where someone crouched cannot be seen. */
  cover?: { x: number; z: number; r: number }[];
}
