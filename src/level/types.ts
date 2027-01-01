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
  | { kind: 'tree'; x: number; z: number; h: number; r: number; /** A thorn tree unless it says otherwise. */ form?: 'acacia' | 'baobab' | 'bare' }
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
  /** A dry-stone wall that runs along a circle, laid without mortar as the first builders did. Angles as yaw, from `a` to `b`. */
  | { kind: 'curve'; x: number; z: number; r: number; a: number; b: number; h: number; thick: number; ruin: number }
  /** A tapered earthen tower with the ends of its beams showing. */
  | { kind: 'earthTower'; x: number; z: number; yaw: number; w: number; h: number; ruin: number }
  /** A clay store on stone feet, under a cap of thatch. */
  | { kind: 'granary'; x: number; z: number; yaw: number; h: number; fallen?: boolean }
  | { kind: 'palisade'; x: number; z: number; yaw: number; len: number; h: number }
  /** A hide stretched over poles. */
  | { kind: 'tent'; x: number; z: number; yaw: number; s: number }
  /** Two posts and a beam, for hanging things from. */
  | { kind: 'rack'; x: number; z: number; yaw: number; w: number; h: number }
  | { kind: 'stairs'; x: number; z: number; w: number; n: number; run: number };

export type StructureOf<K extends Structure['kind']> = Extract<Structure, { kind: K }>;

export interface Spawn {
  id: string;
  kind: EnemyKind;
  x: number; z: number; yaw: number;
  behaviour: 'idle' | 'patrol' | 'kneel';
  patrol?: [number, number][];
  /** Health, and name, when this one is not like the rest. */
  hp?: number; name?: string;
  /** Kneels like one of the ash-dead, and stays so until this is true. With `waits` left out, a kneeling one gets up when Ade comes near. */
  waits?: Cond;
  /** Fights beside the named one: fallen or not, it is back whenever that one has to be fought again. */
  beside?: string;
  /** Size against the rest of its kind, and how dark its armour is. Small differences keep a company from looking cast in one mould. */
  size?: number; tone?: number;
  /** How far from its post it will go. */
  leash?: number;
}

/** Something that is true or not about the story so far. Objectives, barriers and sleepers all wait on these. */
export type Cond =
  | { slain: string[]; /** How many of them, when not all. */ n?: number }
  | { shot: string[]; n?: number }
  | { taken: string } | { fired: string } | { open: string } | { seen: string }
  /** Ade has come this far. */
  | { past: number } | { near: { x: number; z: number; r: number } }
  | { hurt: string; /** Share of health left. */ below: number }
  | { all: Cond[] } | { any: Cond[] } | { not: Cond };

/** Where an objective points: a place, somebody, something to take, something to shoot, or the nearest of several still standing. */
export type Mark = { x: number; z: number; up?: number } | { who: string[] } | { item: string } | { targets: string[] };
export interface Objective {
  id: string; text: string; done: Cond; at?: Mark;
  /** What happens as it begins and when it is done. */
  begin?: TriggerAction[]; then?: TriggerAction[];
  /** Where more arrows are, when it takes arrows to do it. */
  refill?: string;
}

/** A way that is shut until something is done. `look` decides what it is made of; `yaw` turns it. */
export interface Barrier { id: string; look: 'ash' | 'thorns' | 'bridge'; x: number; y: number; z: number; w: number; h: number; /** Length along the road, for a bridge: it hangs by its far end until it comes down. */ d?: number; opens: Cond }
/** Something to put an arrow in. */
export interface Target { id: string; look: 'gourd' | 'rope'; x: number; y: number; z: number; r: number; /** Cannot be hit before this. */ when?: Cond }
/** A closed fight: the ways out are shut while the one named is awake. */
export interface Arena { id: string; x: number; z: number; r: number; boss: string; seals: { x: number; z: number; half: number }[] }

export interface Interactable {
  id: string;
  kind: 'shrine' | 'lore' | 'winch' | 'pickup' | 'altar' | 'supply';
  x: number; z: number; radius: number;
  prompt: string;
  loreId?: string;
  /** Height, when it does not lie on the ground, and which way it lies. */
  y?: number; yaw?: number;
  /** What a pickup or the altar puts in his hands. */
  gives?: Arm;
  /** A spawn whose body this lies beside. It cannot be taken while that one stands. */
  from?: string;
  /** A shrine that blesses him the first time he kneels at it, and the scene that shows it. */
  blesses?: string;
  /** Said and set when it is taken. */
  then?: TriggerAction[];
  /** Its arrows never run out. For places where the way on needs a shot. */
  restocks?: boolean;
  /** A cache: draughts and arrows. */
  heals?: number; arrows?: number;
  /** Cannot be used before this. */
  when?: Cond;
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
  | { type: 'glow' } | { type: 'surge' }
  /** A page of the story, white on black, from STORY_TEXTS. */
  | { type: 'text'; id: string }
  /** The last thing that happens in the chapter. */
  | { type: 'end' };

export interface Trigger {
  id: string;
  /** Waits for this as well as for Ade to be there. */
  when?: Cond;
  minX: number; maxX: number; minZ: number; maxZ: number;
  actions: TriggerAction[];
}

export interface Checkpoint { id: string; x: number; z: number; yaw: number; /** Before a captain: whole again, with every draught he can carry, each time he sets out from here. */ stocked?: boolean; /** What the title screen calls it. */ name?: string }

/** `mood`: a light of its own, from SCENE_MOODS. `in` and `out`: seconds of coming up from black and going down to it. `even`: the camera moves at one speed instead of easing. */
export interface CameraShot { from: Vec3; to?: Vec3; look: Vec3; lookTo?: Vec3; duration: number; fov?: number; mood?: string; in?: number; out?: number; even?: boolean }
/**
 * What someone does at a moment of a cutscene. Without `who` it is Ade: he stands somewhere, plays one of his own clips, or walks (1) the way he faces, running if `run`.
 * With `who` it is the soldier of that spawn, lent to the scene and back at his post when it ends: `walk` is his speed in metres a second.
 */
export interface SceneAct { at: number; who?: string; x?: number; z?: number; yaw?: number; /** The floor's height, where it is well above the ground. */ y?: number; clip?: string; rate?: number; walk?: number; run?: boolean; /** On one knee. */ kneel?: boolean; /** Gets up, awake. */ rise?: boolean; /** Back to his post. */ home?: boolean; /** Shield up, eyes lit. */ armed?: boolean; /** Beaten, on both knees: for one who has already fallen in the fight and has words left. */ spent?: boolean; /** Goes down for good. */ falls?: boolean; /** How brightly the Ash shows in him. 0 is a living man. */ ember?: number }
export interface Cutscene {
  id: string; shots: CameraShot[]; lines?: string; wakes?: string; nameCard?: string;
  acts?: SceneAct[];
  /** Words and cards, by the second. */
  cues?: (TriggerAction & { at: number })[];
  /** Where Ade is when it is over, watched or skipped. */
  leave?: { x: number; z: number; yaw: number };
  /** What follows it, watched or skipped. */
  then?: TriggerAction[];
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
  /** The Throne Court, which is also the training ground. */
  arena: { x: number; z: number; r: number };
  start: string;
  objectives: Objective[];
  barriers: Barrier[];
  targets: Target[];
  arenas: Arena[];
  /** Weapons owned from the first moment. The story starts with none. */
  loadout?: Arm[];
  /** Places where someone crouched cannot be seen. */
  cover?: { x: number; z: number; r: number }[];
}
