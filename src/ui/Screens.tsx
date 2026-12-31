import { useEffect, useState } from 'react';
import { STORY } from '../config/story';
import { game } from '../game';
import { setUi, useUi } from '../state/store';
import { Keys } from './Hud';

const CONTROLS: [string, string][] = [
  ['Move', '[W] [A] [S] [D]'], ['Look', '[Mouse] or arrow keys'], ['Sprint / walk', '[Shift] / [C]'], ['Dodge', '[Space]'], ['Light attack', '[Left mouse] or [J]'], ['Heavy, hold to charge', '[R] or [K]'],
  ['Block, tap to parry', '[Right mouse] or [L]'], ['Lock on, switch', '[Q], [Wheel]'], ['Execute, interact, climb', '[E]'], ['Drink', '[F]'], ['Pause', '[Esc] or [P]'],
];
const Controls = () => <dl className="controls">{CONTROLS.map(([k, c]) => <div key={k}><dt>{k}</dt><dd><Keys text={c} /></dd></div>)}</dl>;

function Settings() {
  const { quality, volume, showFps } = useUi();
  return (
    <div className="settings">
      <label>Volume <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => { const x = +e.target.value; setUi({ volume: x }); game.audio.setVolume(x); }} /></label>
      <button type="button" onClick={() => setUi({ quality: quality === 'high' ? 'low' : 'high' })}>Graphics: {quality === 'high' ? 'High' : 'Performance'}</button>
      <button type="button" onClick={() => setUi({ showFps: !showFps })}>Frame rate: {showFps ? 'Shown' : 'Hidden'}</button>
    </div>
  );
}

export function LoadingScreen() {
  const { progress, loadingText } = useUi();
  return <div className="screen loading"><p>{loadingText}</p><div className="load" style={{ '--v': progress } as React.CSSProperties}><b /></div></div>;
}

export function TitleScreen() {
  const [more, setMore] = useState(false);
  return (
    <div className="screen title">
      <h1>Kingdoms<span>of</span>Ash</h1>
      <p className="chapter">{STORY.chapter}</p>
      <nav><button type="button" className="main" autoFocus onClick={() => game.begin()}>Return home</button><button type="button" onClick={() => setMore(!more)}>{more ? 'Hide controls' : 'Controls and settings'}</button></nav>
      {more && <div className="panel"><Controls /><Settings /></div>}
      <p className="foot">Mouse and keyboard or a gamepad. Best with headphones.</p>
    </div>
  );
}

export function OpeningText() {
  const i = useUi((s) => s.opening);
  if (i < 0) return null;
  return <div className="screen opening"><p key={i}>{STORY.opening[i]}</p></div>;
}

export function PauseScreen() {
  return <div className="screen paused"><h2>Paused</h2><nav><button type="button" className="main" autoFocus onClick={() => game.resume()}>Continue</button></nav><div className="panel"><Controls /><Settings /></div></div>;
}

export function LorePanel() {
  const lore = useUi((s) => s.lore);
  useEffect(() => {
    if (!lore) return;
    const at = performance.now(), f = (e: KeyboardEvent) => { if (performance.now() - at > 250 && ['KeyE', 'Escape', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); game.closeLore(); } };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [lore]);
  if (!lore) return null;
  return <div className="screen lore" onClick={() => game.closeLore()}><article><h2>{lore.title}</h2>{lore.body.map((p) => <p key={p}>{p}</p>)}<button type="button"><kbd>E</kbd>Close</button></article></div>;
}

export function DeadScreen() {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (['KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); game.respawn(); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  return <div className="screen dead"><h1>Ash to ash</h1><p>The ancestors are not finished with you.</p><nav><button type="button" className="main" onClick={() => game.respawn()}><kbd>E</kbd>Rise again</button></nav></div>;
}

export function EndScreen() {
  return <div className="screen ended">{STORY.ending.map((l, i) => <p key={l} style={{ animationDelay: `${0.8 + i * 3}s` }}>{l}</p>)}<h1 style={{ animationDelay: '7s' }}>{STORY.endingTitle}</h1><nav style={{ animationDelay: '8s' }}><button type="button" className="main" onClick={() => location.reload()}>Begin again</button></nav></div>;
}
