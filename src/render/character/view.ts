import type { Group, Vector3 } from 'three';
import type { Simulation } from '../../sim/simulation';
import type { Actor } from '../../sim/types';
import type { CharacterUniforms } from './material';

/** What the stage needs from anything that draws an actor. */
export interface ActorView {
  readonly root: Group; readonly worldParts: Group; readonly uniforms: CharacterUniforms;
  readonly animator: { onStep?: (left: boolean, speed: number) => void; jolt(amount: number, dirX?: number, dirZ?: number): void };
  /** Both ends of the weapon's edge, in the world. */
  readonly tip: Vector3; readonly base: Vector3; readonly bladeGlow: { value: number };
  /** Where each sole is, for contact shadows. Only the hero reports it. */
  soles?(): { x: number; z: number; ground: number; rise: number }[];
  dissolve: number; shake: number;
  update(a: Actor, sim: Simulation, dt: number, alpha: number, wind: Vector3, detail: boolean): void;
  setShadow(on: boolean): void; resetCloth(): void; dispose(): void;
}
