import { type CSSProperties, type ReactNode } from 'react';
import { ARMS, ARSENAL, type Arm } from '../config/arsenal';
import { SPEAKERS, TOUCH_HINTS, type Speaker } from '../config/story';
import { ABILITIES } from '../config/abilities';
import { PLAYER } from '../config/tuning';
import { game } from '../game';
import { PHONE } from '../state/device';
import { useUi } from '../state/store';

const v = (n: number) => ({ '--v': Math.max(0, Math.min(1, n)) }) as CSSProperties;
/** Turns "[E] Execute" style text into key caps. */
/** On a phone the keys are buttons, and have names. */
const BUTTONS: Record<string, string> = { 'Left mouse': 'Strike', R: 'Heavy', 'Right mouse': 'Guard', Space: 'Dodge', C: 'Crouch', E: 'Act', G: 'Wrath', X: 'Stone', Q: 'Hold' };
export const Keys = ({ text }: { text: string }): ReactNode => (PHONE ? text.replace(/\[([^\]]+)\]/g, (m, k: string) => (BUTTONS[k] ? `[${BUTTONS[k]}]` : m)) : text).split(/(\[[^\]]+\])/).map((p, i) => (p.startsWith('[') ? <kbd key={i}>{p.slice(1, -1)}</kbd> : p));

/** Plain silhouettes, drawn to sit quietly in the corner. */
const ICON: Record<Arm, string> = {
  fists: 'M7 10V7.5a1.5 1.5 0 0 1 3 0V6.2a1.5 1.5 0 0 1 3 0v.6a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0V14c0 4-2.6 6-6 6-4 0-5.4-1.8-6.4-4.4L5.2 12A1.5 1.5 0 0 1 7.6 10.400Z',
  bow: 'M7 2.500C14.500 5 17.500 8.400 17.500 12S14.500 19 7 21.500M7 2.500V21.500M2.500 12H21M18.600 9.800 21.300 12 18.600 14.200',
  ashboundBlade: 'M20.500 3.500 10 14M20.500 3.500 18.300 9 11.700 15.600 8.400 12.300 15 5.700ZM7 11l6 6M9.500 14.500 4 20',
  oathkeeper: 'M21 3 9.400 12.200 11.800 14.600ZM21 3C19 9 16 13.200 11.800 14.600M7.200 10.800C8 13.600 10.400 16 13.200 16.800M9.800 14.200 4.600 19.400M3.400 18.200 5.800 20.600',
};
function Arms() {
  const weapon = useUi((s) => s.weapon), owned = useUi((s) => s.owned).split(',') as Arm[], arrows = useUi((s) => s.arrows), stance = useUi((s) => s.stance);
  return (
    <section className="arms" aria-label="Weapons">
      <p key={weapon}>{stance && <em>{stance === 'hidden' ? 'Hidden' : 'Low'}</em>}{ARSENAL[weapon].name}{weapon === 'bow' && <b className={arrows ? '' : 'none'}>{arrows}</b>}</p>
      {owned.length > 1 && <ul>{ARMS.map((a, i) => owned.includes(a) && <li key={a} className={a === weapon ? 'on' : ''} onPointerDown={PHONE ? () => game.input.press(`arm${i + 1}` as 'arm1') : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[a]} /></svg><small>{i + 1}</small></li>)}</ul>}
    </section>
  );
}

/** Ancestral Wrath: a ring that fills as it returns, the seconds left, and its key. */
function Power() {
  const left = useUi((s) => s.power), ready = left === 0, D = ABILITIES.ancestralWrath; if (left < 0) return null;
  return (
    <div className={`power ${ready ? 'ready' : ''}`} style={v(1 - left / D.rest)} role="meter" aria-label={D.name} aria-valuemin={0} aria-valuemax={D.rest} aria-valuenow={Math.round(D.rest - left)} aria-valuetext={ready ? 'Ready' : `${Math.ceil(left)} seconds`}>
      <span><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle className="f" cx="22" cy="22" r="19" pathLength="1" /><path d="M11 27C14 17 24 11 34 13C27 16 22 21 20 30C18 27 15 26 11 27Z" /></svg>{!ready && <b>{Math.ceil(left)}</b>}</span>
      <p>{D.name}<kbd>G</kbd></p>
    </div>
  );
}

export function Hud() {
  const s = useUi();
  if (s.screen === 'loading' || s.screen === 'story' || s.screen === 'title' || s.screen === 'dead' || s.screen === 'ended' ) return null;
  const quiet = s.letterbox || s.screen !== 'playing';
  return (
    <div className={`hud ${s.screen === 'paused' ? 'away' : ''}`}>
      <div className={`letterbox ${s.letterbox ? 'on' : ''}`} />
      <div className="hurt" style={{ opacity: Math.max(s.hurt * 0.75, s.hp < 0.3 ? 0.4 : 0) }} />
      <div className={`focus ${s.focus ? 'on' : ''}`} />
      {PHONE && s.letterbox && s.screen === 'playing' && !s.skip && <button type="button" className="skipper" onPointerDown={() => game.input.press('interact')}>Skip</button>}
      <section className={`vitals ${s.blessed ? 'blessed' : ''} ${quiet ? 'off' : ''}`} aria-label="Ade">
        <div className="gauge hp" style={v(s.hp)} role="meter" aria-label="Health" aria-valuenow={Math.round(s.hp * 100)}><i /><b /></div>
        <div className={`gauge st ${s.exhausted ? 'spent' : ''}`} style={v(s.stamina)} role="meter" aria-label="Stamina" aria-valuenow={Math.round(s.stamina * 100)}><b /></div>
        <div className="gourds" aria-label={`${s.heals} draughts left`}>{Array.from({ length: Math.max(PLAYER.heal.charges, s.heals) }, (_, i) => <span key={i} className={i < s.heals ? 'full' : ''} />)}<kbd>F</kbd></div>
      </section>
      {!quiet && <Arms />}
      {!quiet && <Power />}
      <section className={`goals ${quiet ? 'off' : ''}`} aria-label="Objective">{s.objective && <p className="objective" key={`o-${s.objective}`}>{s.objective}{s.count && <small>{s.count}</small>}</p>}{s.done && <p className="met" key={`d-${s.done.id}`}>{s.done.text}</p>}</section>
      {s.dark > 0 && <div className="dark" style={{ opacity: s.dark }} />}
      {s.boss && !s.letterbox && s.screen === 'playing' && (
        <section className="boss" aria-label={s.boss.name}>
          <h2>{s.boss.name}</h2>
          <div className="gauge hp" style={v(s.boss.hp)}><i /><b />{s.boss.marks.map((m) => <s key={m} style={{ left: `${m * 100}%` }} />)}</div>
          <div className="posture" style={v(s.boss.posture)}><b /></div>
        </section>
      )}
      {s.prompt && !quiet && <p className={`prompt ${s.prompt.blocked ? 'blocked' : ''}`} onPointerDown={PHONE ? () => game.input.press('interact') : undefined}>{!s.prompt.blocked && <kbd>E</kbd>}{s.prompt.text}</p>}
      {s.hint && !quiet && <aside className="hint" key={`h-${s.hint.title}`}><h3>{s.hint.title}</h3><p><Keys text={(PHONE && TOUCH_HINTS[s.hint.title]) || s.hint.body} /></p></aside>}
      {s.skip && (PHONE ? <button type="button" className="skipper" onPointerDown={() => game.input.press('interact')}>Tap again to skip</button> : <p className="skip">Press <kbd>Space</kbd> again to skip</p>)}
      {s.standIn && <p className="standin">Temporary narration</p>}
      {s.toast && <p className="toast" key={`t-${s.toast}`}>{s.toast}</p>}
      {s.place && <header className="place" key={`p-${s.place.title}`}><h1>{s.place.title}</h1><p>{s.place.subtitle}</p></header>}
      {s.nameCard && <header className="namecard"><h1>{s.nameCard.name}</h1><p>{s.nameCard.line}</p></header>}
      {s.subtitle && <p className={`subtitle ${s.subtitle.who === 'THE ASH' ? 'ash' : s.subtitle.who === 'NARRATOR' ? 'tale' : s.subtitle.who === 'THE ANCESTORS' ? 'rite' : ''}`} key={`s-${s.subtitle.id}`} aria-live="polite">{s.subtitle.who && SPEAKERS[s.subtitle.who as Speaker] && <b>{SPEAKERS[s.subtitle.who as Speaker]}</b>}{s.subtitle.text}</p>}
      {s.showFps && <p className="fps">{s.fps} fps</p>}
    </div>
  );
}
