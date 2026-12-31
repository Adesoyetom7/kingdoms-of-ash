import type { Actor, ActorState, StateName } from './types';

/** The single way to change what an actor is doing. */
export function setState(a: Actor, name: StateName, dur = Infinity, extra: Partial<ActorState> = {}) {
  a.state = { name, t: 0, dur, ...extra };
  a.hitIds.clear();
}
