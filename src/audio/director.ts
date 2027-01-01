import { MUSIC_RULES as M, type MusicState } from '../config/music';

/** What is true of the game this frame, as far as music cares. */
export interface Facts {
  /** Decided by the story itself (a screen, a page, a scene). It wins over everything that happens on the field. */
  told: MusicState | null;
  dead: boolean; /** In a fight. */ fight: boolean; /** In a fight with somebody who has a name. */ boss: boolean; /** His second life. */ rage: boolean;
  /** A great foe is changing right now. */ turning: boolean; /** A foe is near who does not know of Ade yet, or is beginning to wonder. */ threat: boolean; /** By a place of the ancestors. */ holy: boolean;
}

/** Decides what should be playing. It knows nothing of sound, so it can be tested. */
export class Director {
  state: MusicState = 'silent'; private held = 0; private quiet = 99; private wrath = 0; private won = 0;
  /** Ancestral Wrath has been loosed. */
  unleash() { this.wrath = M.wrath; }
  /** Somebody with a name has fallen. `seconds` is how long the music of it lasts. */
  win(seconds: number) { this.won = seconds; this.wrath = 0; }
  /** A new life, a loaded journey, another level: nothing carries over. */
  reset() { this.quiet = 99; this.wrath = this.won = this.held = 0; }
  update(dt: number, f: Facts): MusicState {
    this.held += dt; this.wrath = Math.max(0, this.wrath - dt); this.won = Math.max(0, this.won - dt); this.quiet = f.fight || f.boss ? 0 : this.quiet + dt;
    const next = this.pick(f); if (next !== this.state) { this.state = next; this.held = 0; } return this.state;
  }
  private pick(f: Facts): MusicState {
    if (f.told) return f.told; if (f.dead) { this.wrath = this.won = 0; return 'defeat'; } if (f.turning) { this.wrath = 0; return 'turn'; }
    if (f.fight || f.boss) { this.won = 0; if (this.wrath > 0) return 'wrath'; return f.boss ? (f.rage ? 'bossRage' : 'boss') : 'combat'; }
    if (this.won > 0) return 'victory';
    // The fight has only just ended, or only seems to have. Wrath has nothing left to answer.
    if (this.quiet < M.calm && ['combat', 'boss', 'bossRage', 'wrath'].includes(this.state)) { if (this.state === 'wrath') return 'combat'; return this.state; }
    const want: MusicState = f.holy ? 'ancestors' : f.threat ? 'danger' : 'explore';
    if ((this.state === 'danger' || this.state === 'explore') && (want === 'danger' || want === 'explore') && want !== this.state && this.held < M.settle) return this.state;
    return want;
  }
}
