import { ARSENAL, BOW, TAKEDOWN } from '../../../config/arsenal';
import { ATTACK_CLIPS, FADES, FINISHER_HIT, STATE_CLIPS as S, type Segment } from '../../../config/heroMotion';
import { PLAYER } from '../../../config/tuning';
import { attackClipTime } from '../../../sim/heroMotion';
import { clamp, lerp } from '../../../sim/math';
import type { Simulation } from '../../../sim/simulation';
import type { Actor } from '../../../sim/types';
import { ClipAnimator, type Act } from './clipAnimator';
import type { ClipBank } from './clipBank';

/** Decides which moment of which clip Ade shows, from what the simulation says he is doing. It never decides anything the other way round. */
export class HeroAnimator extends ClipAnimator {
  private airT = 0;
  constructor(bank: ClipBank) { super(bank, S); }

  /** `lead` is the little time since the last simulation step, so motion is smooth at any frame rate. */
  update(a: Actor, sim: Simulation, dt: number, lead: number) {
    const act = this.choose(a, sim, dt, lead), s = a.state.name, guard = s === 'block', pc = sim.player, W = ARSENAL[pc.weapon], bare = !W.blade;
    this.move(a, dt, { stance: bare ? S.fistStance : S.stance, cover: bare ? S.fistGuard : S.guard, crouch: pc.crouching && (s === 'move' || s === 'aim'), arms: pc.weapon === 'bow' ? null : bare ? S.fistStance : S.stance, aim: s === 'aim' ? this.drawn(a, sim) : undefined, free: s === 'move' || s === 'aim' || (s === 'traverse' && !a.state.fired) || guard || s === 'heal', guard, ready: sim.inCombat || sim.player.lockId !== null, wounded: a.hp / a.maxHp < PLAYER.wounded });
    this.show(act, dt);
  }

  /** Reaching back, nocking and drawing as the pull grows, then holding, then the hand flying open after the shot. */
  private drawn(a: Actor, sim: Simulation): Segment & { time: number } {
    const s = a.state, c = s.charge ?? 0;
    if (s.fired) { const t = BOW.again - sim.player.nock; return t < 0.34 ? { ...S.bowLoose, time: S.bowLoose.from + t * 1.05 } : { ...S.bowNock, time: S.bowNock.from + (t - 0.34) * 0.4 }; }
    return c >= 1 ? { ...S.bowHold, time: 0.2 + 0.1 * Math.sin(this.idleT * 1.3) } : { ...S.bowNock, time: lerp(S.bowNock.from + 0.1, S.bowNock.to, c) };
  }

  private choose(a: Actor, sim: Simulation, dt: number, lead: number): Act {
    const s = a.state, t = Math.max(0, s.t - 1 / 60 + lead), over = (seg: Segment, d: number, ease = 1) => seg.from + (seg.to - seg.from) * clamp(t / d, 0, 1) ** ease, F = FADES;
    this.airT = a.grounded || s.name === 'traverse' ? 0 : this.airT + dt;
    switch (s.name) {
      case 'attack': {
        const atk = s.attack!, c = ATTACK_CLIPS[atk.id]; if (!c) break;
        if (c.lead && t < atk.windup - c.lead.until) { const L = c.lead; return { key: `${atk.id}:lead`, fade: F.attack, seg: L, time: L.from + (L.to - L.from) * clamp(t / (atk.windup - L.until), 0, 1) }; }
        return { key: atk.id, fade: c.lead ? 0.1 : /^(light|punch|riposte)/.test(this.key) ? F.chain : F.attack, seg: c, time: attackClipTime(atk.id, atk, t) };
      }
      case 'dodge': {
        if (s.variant === 1) { const left = s.dirX! > 0; return { key: left ? 'dodge1L' : 'dodge1R', fade: F.dodge, seg: { ...S.step, mirror: !left }, time: over(S.step, s.dur * 0.92), armFrom: left ? undefined : S.stance }; }
        return s.variant === 2 ? { key: 'dodge2', fade: F.dodge, seg: S.sway, time: over(S.sway, s.dur) } : { key: 'dodge0', fade: F.dodge, seg: S.roll, time: over(S.roll, s.dur) };
      }
      case 'deflect': return { key: `deflect${s.variant}`, fade: F.deflect, seg: { ...S.deflect, aim: s.variant ? 0.24 : -0.14 }, time: over(S.deflect, s.dur, 0.8) };
      case 'block': if (s.variant === 1 && t < 0.22) return { key: 'guardHit', fade: 0.04, seg: S.guardHit, time: over(S.guardHit, 0.22, 0.6) }; break;
      case 'hit': {
        if (s.variant === 1) return { key: 'hitHeavy', fade: F.hit, seg: S.hitHeavy, time: over(S.hitHeavy, s.dur, 0.8), armFrom: S.stance };
        const side = Math.abs(s.dirX ?? 0) > 0.6, seg: Segment = side ? { ...S.hitSide, mirror: s.dirX! > 0 } : S.hitFront;
        return { key: side ? `hitSide${s.dirX! > 0 ? 'L' : 'R'}` : 'hitFront', fade: F.hit, seg, time: over(seg, s.dur, 0.8), armFrom: S.stance };
      }
      case 'knockdown': return { key: 'knockdown', fade: F.knockdown, seg: S.knockdown, time: over(S.knockdown, s.dur * 0.92) };
      case 'arise': return { key: 'arise', fade: F.arise, seg: S.arise, time: over(S.arise, s.dur) };
      case 'guardBreak': return { key: 'guardBreak', fade: F.guardBreak, seg: S.guardBreak, time: over(S.guardBreak, s.dur * 0.9) };
      case 'dead': return { key: 'dead', fade: F.dead, seg: S.dead, time: Math.min(S.dead.to, S.dead.from + t) };
      case 'jump': {
        const c = S.jump, air = (2 * PLAYER.jump.speed) / 22;
        return { key: 'jump', fade: F.jump, seg: c, air: true, time: s.fired ? c.to + Math.min(0.34, (t - s.charge!) * 1.5) : c.from + (c.to - c.from) * Math.min(1, t / air) };
      }
      case 'traverse': {
        if (!s.fired) break; // still walking up to it
        const k = t / s.dur, seg = (key: string, c: Segment, u: number): Act => ({ key: `traverse-${key}`, fade: F.traverse, seg: c, air: true, time: c.from + (c.to - c.from) * clamp(u, 0, 1) });
        if (s.link!.kind === 'leap') return seg('leap', S.leap, k); if (s.reverse) return seg('drop', S.drop, k);
        return k < 0.24 ? seg('grab', S.grab, k / 0.24) : k < 0.66 ? seg('climb', S.climb, (k - 0.24) / 0.6) : { ...seg('up', S.rise, 0.25 + 0.75 * ((k - 0.66) / 0.34)), fade: 0.2 };
      }
      case 'takedown': { const b = !!s.variant, c = b ? S.takedownBlade : S.takedownFists, h = b ? FINISHER_HIT.takedownBlade : FINISHER_HIT.takedownFists, at = TAKEDOWN.impactAt; return { key: 'takedown', fade: 0.18, seg: c, time: t < at ? lerp(c.from, h, (t / at) ** 1.5) : Math.min(c.to, lerp(h, c.to, ((t - at) / (s.dur - at)) ** 0.9)) }; }
      case 'execute': if (!ARSENAL[sim.player.weapon].blade) { const c = S.finisherFists, h = FINISHER_HIT.finisherFists, at = PLAYER.execution.impactAt; return { key: 'executeFists', fade: F.execute, seg: c, time: t < at ? lerp(c.from, h, (t / at) ** 1.4) : Math.min(c.to, lerp(h, c.to, (t - at) / (s.dur - at))) }; } else {
        const c = s.variant ? S.finisherGreat : S.finisher, h = s.variant ? FINISHER_HIT.finisherGreat : FINISHER_HIT.finisher, at = PLAYER.execution.impactAt;
        return { key: s.variant ? 'executeGreat' : 'execute', fade: F.execute, seg: c, time: t < at ? lerp(c.from, h, (t / at) ** 1.25) : Math.min(c.to, lerp(h, c.to, (t - at) / (s.dur - at))) };
      }
      case 'interact': if (s.variant === 3) return { key: 'pickUp', fade: 0.24, seg: S.pickUp, time: over(S.pickUp, s.dur) }; if (s.variant === 1) { const down = 0.45, up = s.dur - 0.75; return t < up ? { key: 'kneel', fade: F.interact, seg: S.kneel, time: over(S.kneel, down) } : { key: 'rise', fade: 0.2, seg: S.rise, time: lerp(S.rise.from, S.rise.to, (t - up) / 0.75) }; } break;
      case 'scene': { const c = (S as Record<string, Segment>)[s.scene!]; return { key: `scene-${s.scene}`, fade: 0.35, seg: c, time: Math.min(c.to, c.from + t * s.rate!) }; }
      case 'ability': return { key: 'ability', fade: F.ability, seg: S.shout, time: over(S.shout, s.dur) };
    }
    if (this.airT > 0.22) return { key: 'fall', fade: 0.2, seg: S.jump, air: true, time: 2.05 };
    // Coming back from a move settles more slowly the bigger the move was.
    const from = this.key; return { key: 'move', fade: /^(knock|arise|execute|ability|rise|dead)/.test(from) ? 0.35 : /^(dodge|jump|deflect|guardHit)/.test(from) ? 0.18 : F.move };
  }
}
