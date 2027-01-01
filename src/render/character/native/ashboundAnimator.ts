import { TAKEDOWN } from '../../../config/arsenal';
import { ASHBOUND_FADES as F, type FoeBody } from '../../../config/ashbound';
import { HERO, type Segment } from '../../../config/heroMotion';
import { PLAYER } from '../../../config/tuning';
import { RESURRECTION } from '../../../config/enemies';
import { engaged, RISING } from '../../../sim/enemy';
import { attackClipTime } from '../../../sim/heroMotion';
import { clamp } from '../../../sim/math';
import type { Actor } from '../../../sim/types';
import { ClipAnimator, type Act } from './clipAnimator';
import type { ClipBank } from './clipBank';

/** Seconds he takes to sink to his knees when his posture breaks. */
const SINK = 1.15;

/**
 * Decides which moment of which clip a soldier shows. The order of the cases is the order of importance: the rules hold one body
 * state at a time and decide what may interrupt what (enemy.ts, combat.ts), so the picture can never argue with them.
 */
export class AshboundAnimator extends ClipAnimator {
  constructor(bank: ClipBank, private body: FoeBody) { super(bank, body.clips, body.height / HERO.height); this.floored = /^(dead|fall|thrown|knockdown|arise|rise|broken|dormant)/; }

  update(a: Actor, dt: number, lead: number) {
    const act = this.choose(a, lead), b = a.brain!, s = a.state.name;
    this.move(a, dt, { free: s === 'move' || s === 'block', guard: b.mode === 'guarding' || s === 'block', raise: this.body.heavy ? 9 : 16, ready: engaged(a) || b.mode === 'alerted' });
    this.show(act, dt);
  }

  private choose(a: Actor, lead: number): Act {
    const C = this.body.clips, s = a.state, t = Math.max(0, s.t - 1 / 60 + lead), over = (g: Segment, d: number, ease = 1) => g.from + (g.to - g.from) * clamp(t / d, 0, 1) ** ease, kneel = Math.min(C.broken.to, C.broken.from + (C.broken.to - C.broken.from) * (t / SINK));
    switch (s.name) {
      case 'dead':
        if (s.variant === 1) return { key: 'fall', fade: 0.12, seg: C.fall, time: C.fall.to };
        if (s.variant === 3) return { key: 'taken', fade: 0.12, seg: C.dead, time: Math.min(C.dead.to, C.dead.from + (TAKEDOWN.duration - TAKEDOWN.impactAt + t) * 1.5) };
        return s.variant === 2 ? { key: 'thrown', fade: F.knockdown, seg: C.knockdown, time: over(C.knockdown, 1.3) } : { key: 'dead', fade: F.dead, seg: C.dead, time: Math.min(C.dead.to, C.dead.from + t * 1.25) };
      // Held on his knees until the blade goes in, then he falls.
      case 'executed': if (s.variant === 2) { const at = TAKEDOWN.impactAt; return t < at ? { key: 'move', fade: F.move } : { key: 'taken', fade: 0.1, seg: C.dead, time: C.dead.from + (t - at) * 1.5 }; } else { const at = PLAYER.execution.impactAt; return { key: 'fall', fade: 0.12, seg: C.fall, time: t < at ? C.fall.from : Math.min(C.fall.to, C.fall.from + (t - at) * 1.3) }; }
      case 'broken': return { key: 'broken', fade: F.broken, seg: C.broken, time: kneel };
      case 'knockdown': return { key: 'knockdown', fade: F.knockdown, seg: C.knockdown, time: over(C.knockdown, s.dur * 0.9) };
      case 'arise': return { key: 'arise', fade: F.arise, seg: C.arise, time: over(C.arise, s.dur) };
      case 'recoil': return { key: 'recoil', fade: F.recoil, seg: C.recoil, time: over(C.recoil, s.dur, 0.75) };
      case 'hit': {
        const side = Math.abs(s.dirX ?? 0) > 0.6 && !s.variant, g: Segment = side ? { ...C.hitSide, mirror: s.dirX! > 0 } : C.hitFront;
        return { key: side ? `hitSide${s.dirX! > 0 ? 'L' : 'R'}` : `hitFront${s.variant ?? 0}`, fade: F.hit, seg: g, time: over(g, s.dur, 0.8) };
      }
      case 'attack': { const k = s.attack!, c = this.body.attacks[k.id]; if (!c || (c.rest && t > k.windup + k.active + c.rest)) return { key: 'move', fade: 0.3 }; return { key: s.attack!.id, fade: /[23]$/.test(s.attack!.id) || this.key === 'guardHit' ? F.chain : this.body.heavy ? 0.24 : F.attack, seg: c, time: attackClipTime(s.attack!.id, s.attack!, t) }; }
      case 'block': return { key: 'guardHit', fade: F.guardHit, seg: C.guardHit, time: over(C.guardHit, s.dur, 0.6) };
      case 'dormant': return { key: 'dormant', fade: 0.3, seg: C.kneel, time: C.kneel.from };
      // Down on his knees, held there while the Ash runs back in, up again, and the shout.
      case 'phaseShift': if (s.variant === RISING) { const R = RESURRECTION, up = R.burst - 0.35; return t < R.stands ? { key: 'broken', fade: F.broken, seg: C.broken, time: kneel } : t < up ? { key: 'rise', fade: F.rise, seg: C.rise, time: C.rise.from + (C.rise.to - C.rise.from) * clamp((t - R.stands) / (up - R.stands), 0, 1) } : { key: 'shout', fade: 0.3, seg: C.shout, time: C.shout.from + (C.shout.to - C.shout.from) * clamp((t - up) / (s.dur - up), 0, 1) }; }
        return { key: 'shout', fade: 0.3, seg: C.shout, time: over(C.shout, s.dur) };
      case 'rise': return { key: 'rise', fade: F.rise, seg: C.rise, time: over(C.rise, s.dur) };
    }
    return { key: 'move', fade: F.move };
  }
}
