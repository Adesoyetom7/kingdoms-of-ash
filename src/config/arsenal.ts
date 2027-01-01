import { WEAPONS, edgeOf, type WeaponId } from './weapons';

/** What Ade fights with, in the order he earns them. Keys 1 to 4 pick among those he owns. */
export type Arm = 'fists' | 'bow' | 'ashboundBlade' | 'oathkeeper';
export const ARMS: Arm[] = ['fists', 'bow', 'ashboundBlade', 'oathkeeper'];

/** The blows one way of fighting is made of. Ids are attacks in attacks.ts. */
export interface Moves { light: string[]; heavy: string; /** Heavy pressed in the middle of a light chain. */ branch: string; /** Struck out of a run or a roll. */ lunge: string; riposte: string; counter: string; /** What a heavy held to the full becomes. */ held?: string }
/** What the path of a blow is tested with: half thickness, unseen reach, and its length against the blade the path was recorded from. */
export interface Cut { thickness: number; reach: number; stretch: number }
export interface ArmDef {
  name: string; moves: Moves; cut: Cut;
  /** Multipliers on what each blow does. */
  damage: number; posture: number;
  /** Something sharp: it decides the sounds, the sparks and how a stealth attack looks. */
  blade: boolean;
  /** What it becomes once the ancestors have blessed it. */
  awakened?: Awakened;
}
/** Damage is given blow by blow, as it lands on an unarmoured foe. `posture` multiplies what each blow does; `stamina` what it costs him to fight with it in hand. */
export interface Awakened { damage: Record<string, number>; posture: number; stamina: number; /** The blows that answer a parry or a perfect dodge strike this much harder than a light cut. It is already in `damage`. */ critical: number; /** Extra from a heavy held back, at its most. */ charge: number }

const SWORD: Moves = { light: ['light1', 'light2', 'light3', 'light4'], heavy: 'heavy', branch: 'heavyBranch', lunge: 'lunge', riposte: 'riposte', counter: 'counter' };
const HANDS: Moves = { light: ['punch1', 'punch2', 'punch3', 'punch4'], heavy: 'kick', branch: 'kick', lunge: 'kickRun', riposte: 'punchHard', counter: 'punchCounter' };
/** Every sword path was recorded with Oathkeeper in the hand. A shorter blade uses the same path, cut short. */
const cutOf = (id: WeaponId): Cut => ({ thickness: WEAPONS[id].thickness, reach: WEAPONS[id].reach, stretch: edgeOf(WEAPONS[id])[1] / edgeOf(WEAPONS.oathkeeper)[1] });

export const ARSENAL: Record<Arm, ArmDef> = {
  fists: { name: 'Bare hands', moves: HANDS, cut: { thickness: 0.16, reach: 0.2, stretch: 1 }, damage: 1, posture: 1, blade: false },
  /** With the bow in hand the heavy button still kicks. Shooting is a state of its own, see BOW. */
  bow: { name: 'Hunter\'s Bow', moves: HANDS, cut: { thickness: 0.16, reach: 0.2, stretch: 1 }, damage: 1, posture: 1, blade: false },
  ashboundBlade: { name: 'Ashbound Blade', moves: SWORD, cut: cutOf('ashboundBlade'), damage: 1, posture: 1, blade: true },
  oathkeeper: { name: 'The Oathkeeper', moves: { ...SWORD, held: 'judgment' }, cut: cutOf('oathkeeper'), damage: 1.2, posture: 1.2, blade: true,
    awakened: { damage: { light1: 45, light2: 45, light3: 45, light4: 55, heavy: 75, heavyBranch: 75, lunge: 50, riposte: 90, counter: 90, judgment: 115 }, posture: 1.5, stamina: 0.85, critical: 2, charge: 0.4 } },
};

export const BOW = {
  /** Most arrows the quiver holds, how many come with it, and how many a place of rest makes it up to. */
  most: 20, first: 12, rest: 12,
  /** Seconds to reach the full draw, and seconds before the next arrow is on the string. */
  draw: 0.6, again: 0.62,
  /** An arrow let go before this share of the draw is not shot at all. Between it and a full draw, speed and damage rise together. */
  least: 0.45, weak: 0.55,
  speed: 46, gravity: 6, life: 3,
  /** Where it strikes hardest, as a share of the target's height, and by how much. */
  head: 0.86, headDamage: 1.6,
  /** How far beside a hanging mark the reticle may rest and still mean it, in metres, and how near the arrow itself must pass. */
  markAim: 0.3, markHit: 0.12,
  /** Against someone who has not noticed him. */
  unaware: 2.8,
  /** How near Ade must pass to take a spent arrow back, and how far its strike on stone is heard. */
  pickUp: 1.2, heard: 7,
  /** Height and side of the arrow as it leaves, in Ade's own frame. */
  from: [-0.06, 1.5, 0.55],
} as const;

/** A quiet attack from behind on someone who has not noticed Ade. */
export const TAKEDOWN = { range: 1.9, behind: 1.55, height: 1.2, spacing: 0.82, duration: 1.45, impactAt: 0.52 } as const;
