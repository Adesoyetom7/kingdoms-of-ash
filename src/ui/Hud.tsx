import { type CSSProperties, type ReactNode } from 'react';
import { PLAYER } from '../config/tuning';
import { useUi } from '../state/store';

const v = (n: number) => ({ '--v': Math.max(0, Math.min(1, n)) }) as CSSProperties;
/** Turns "[E] Execute" style text into key caps. */
export const Keys = ({ text }: { text: string }): ReactNode => text.split(/(\[[^\]]+\])/).map((p, i) => (p.startsWith('[') ? <kbd key={i}>{p.slice(1, -1)}</kbd> : p));

export function Hud() {
  const s = useUi();
  if (s.screen === 'loading' || s.screen === 'title' || s.screen === 'dead' || s.screen === 'ended' || s.opening >= 0) return null;
  const quiet = s.letterbox || s.screen !== 'playing';
  return (
    <div className="hud">
      <div className={`letterbox ${s.letterbox ? 'on' : ''}`} />
      <div className="hurt" style={{ opacity: Math.max(s.hurt * 0.75, s.hp < 0.3 ? 0.4 : 0) }} />
      <div className={`focus ${s.focus ? 'on' : ''}`} />
      <section className={`vitals ${quiet ? 'off' : ''}`} aria-label="Ade">
        <div className="gauge hp" style={v(s.hp)} role="meter" aria-label="Health" aria-valuenow={Math.round(s.hp * 100)}><i /><b /></div>
        <div className={`gauge st ${s.exhausted ? 'spent' : ''}`} style={v(s.stamina)} role="meter" aria-label="Stamina" aria-valuenow={Math.round(s.stamina * 100)}><b /></div>
        <div className="gourds" aria-label={`${s.heals} draughts left`}>{Array.from({ length: PLAYER.heal.charges }, (_, i) => <span key={i} className={i < s.heals ? 'full' : ''} />)}<kbd>F</kbd></div>
      </section>
      <p className={`objective ${quiet ? 'off' : ''}`} key={s.objective}>{s.objective}</p>
      {s.boss && !s.letterbox && s.screen === 'playing' && (
        <section className="boss" aria-label={s.boss.name}>
          <h2>{s.boss.name}</h2>
          <div className="gauge hp" style={v(s.boss.hp)}><i /><b /></div>
          <div className="posture" style={v(s.boss.posture)}><b /></div>
          <div className="lives">{Array.from({ length: s.boss.phases + 1 }, (_, i) => <span key={i} className={i <= s.boss!.phases - s.boss!.phase ? 'full' : ''} />)}</div>
        </section>
      )}
      {s.prompt && !quiet && <p className={`prompt ${s.prompt.blocked ? 'blocked' : ''}`}>{!s.prompt.blocked && <kbd>E</kbd>}{s.prompt.text}</p>}
      {s.hint && !quiet && <aside className="hint" key={s.hint.title}><h3>{s.hint.title}</h3><p><Keys text={s.hint.body} /></p></aside>}
      {s.toast && <p className="toast" key={s.toast}>{s.toast}</p>}
      {s.place && <header className="place" key={s.place.title}><h1>{s.place.title}</h1><p>{s.place.subtitle}</p></header>}
      {s.nameCard && <header className="namecard"><h1>{s.nameCard.name}</h1><p>{s.nameCard.line}</p></header>}
      {s.subtitle && <p className={`subtitle ${s.subtitle.who === 'THE ASH' ? 'ash' : ''}`} key={s.subtitle.id} aria-live="polite">{s.subtitle.who && <b>{s.subtitle.who === 'THE ASH' ? 'The Ash' : s.subtitle.who === 'ADE' ? 'Ade' : 'The Exiled Guardian'}</b>}{s.subtitle.text}</p>}
      {s.showFps && <p className="fps">{s.fps} fps</p>}
    </div>
  );
}
