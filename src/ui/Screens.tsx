import { useEffect, useState } from 'react';
import { STORY } from '../config/story';
import { QUALITY, type Quality } from '../config/quality';
import { type Bus, REFERENCES } from '../config/music';
import { NARRATOR, TEMPORARY_VOICE } from '../config/voice';
import { VOICE_FILES } from '../config/voiceFiles';
import { game } from '../game';
import { PHONE } from '../state/device';
import { setUi, useUi } from '../state/store';
import { Keys } from './Hud';
import { EndScreen } from './Story';

const CONTROLS: [string, string][] = [
  ['Move', '[W] [A] [S] [D]'], ['Look', '[Mouse] or arrow keys'], ['Run', 'Hold [Shift]'], ['Crouch', '[C]'], ['Dodge', '[Space] with a direction'], ['Light attack', '[Left mouse] or [J]'], ['Heavy, hold to charge', '[R] or [K]'],
  ['Block, tap to parry', '[Right mouse] or [L]'], ['Bow: aim, then loose', 'Hold [Right mouse], [Left mouse]'], ['Weapons', '[1] [2] [3] [4]'], ['Ancestral Wrath', '[G]'], ['Switch target', '[Wheel]'], ['Hard lock', '[Q]'], ['Throw a stone', '[X]'], ['Take, finish, climb', '[E]'], ['Jump', '[V]'], ['Drink', '[F]'], ['Pause', '[Esc] or [P]'], ['Read-out', '[F3]'],
];
const TOUCH_CONTROLS: [string, string][] = [
  ['Walk, run', 'Left thumb. Push past the ring to run'], ['Look', 'Slide your right thumb'], ['Light attack', '[Strike]'], ['Heavy, hold to charge', '[Heavy]'], ['Block, tap to parry', '[Guard]'], ['Dodge', '[Dodge] with a direction'],
  ['Bow: aim, then loose', 'Hold [Shoot], slide, let go'], ['Weapons', 'Tap them, top right'], ['Take, finish, climb', '[Act], when it lights up'], ['Drink', '[Drink]'], ['Ancestral Wrath', '[Wrath]'], ['Stay on one enemy', '[Hold]'], ['Throw a stone', '[Stone], while crouched'],
];
const Controls = () => <dl className="controls">{(PHONE ? TOUCH_CONTROLS : CONTROLS).map(([k, c]) => <div key={k}><dt>{k}</dt><dd><Keys text={c} /></dd></div>)}</dl>;

const LEVELS = Object.keys(QUALITY) as Quality[];
const CC = 'https://creativecommons.org/licenses/by/4.0/', Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;
/** The Ade line is a licence condition (CC BY 4.0): keep it while that model is in the game. */
function Credits() {
  return (
    <div className="panel credits">
      <h2>Credits</h2>
      <p><b>Ade</b> Model created with <Out to="https://www.meshy.ai/">Meshy</Out> – <Out to={CC}>CC BY 4.0 License</Out>. Changed for the game: textures compressed, animations trimmed, blended and retimed.</p>
      <p><b>Weapons, the Ashbound, the Corrupted Brute, the Hollow General, and the gates, walls, houses, statues and shrine of the Homeland</b> Original models made for Kingdoms of Ash.</p>
      <p><b>The Exiled Guardian, the ground and the older stonework</b> Built from MakeHuman base bodies and Poly Haven surface scans, both CC0.</p>
      <p><b>Music</b> Written for Kingdoms of Ash, and played from instrument recordings by <Out to="https://github.com/sgossner/VCSL">Versilian Studios</Out> (VCSL and VSCO 2 Community Edition, CC0).</p>
      <p><b>Sound</b> Field and studio recordings from <Out to="https://freesound.org/">Freesound</Out>, each released by its maker as CC0, found through the <Out to="https://zenodo.org/records/4060432">FSD50K</Out> collection.</p>
      {TEMPORARY_VOICE && <p><b>Voices</b> A temporary synthetic reading made with YarnGPT2b, a model of Nigerian English (Apache 2.0), standing in until people record it.</p>}
      {!TEMPORARY_VOICE && VOICE_FILES.length > 0 && <p><b>Narration</b> {NARRATOR}, made with ElevenLabs.</p>}
      <p><b>Lettering</b> Marcellus SC and Spectral, SIL Open Font License.</p>
    </div>
  );
}

const FADERS: [Bus, string][] = [['master', 'Everything'], ['music', 'Music'], ['narration', 'Voices'], ['sfx', 'Effects'], ['ambience', 'Surroundings']];
function Settings() {
  const { quality, levels, muted, shake, showFps, narration, markers, references, refCount, ownVoice } = useUi();
  return (
    <div className="settings">
      {FADERS.map(([b, name]) => <label key={b}>{name} <input type="range" min={0} max={1} step={0.05} value={levels[b]} onChange={(e) => setUi({ levels: { ...levels, [b]: +e.target.value } })} /></label>)}
      <button type="button" aria-pressed={muted} onClick={() => setUi({ muted: !muted })}>Sound: {muted ? 'Off' : 'On'}</button>
      <button type="button" onClick={() => { if (narration) game.audio.hush(); setUi({ narration: !narration }); }}>Spoken lines: {narration ? 'On' : 'Off'}</button>
      <label>Camera shake <input type="range" min={0} max={1.5} step={0.1} value={shake} onChange={(e) => setUi({ shake: +e.target.value })} /></label>
      <button type="button" onClick={() => setUi({ quality: LEVELS[(LEVELS.indexOf(quality) + 1) % LEVELS.length] })}>Graphics: {QUALITY[quality].name}</button>
      <button type="button" onClick={() => setUi({ markers: !markers })}>Objective marker: {markers ? 'Shown' : 'Hidden'}</button>
      <button type="button" onClick={() => setUi({ showFps: !showFps })}>Frame rate: {showFps ? 'Shown' : 'Hidden'}</button>
      <label className="files">Try your own audio files <input type="file" accept="audio/*,.mp3" multiple onChange={(e) => game.useFiles(e.target.files)} /><small>{refCount || ownVoice ? `${refCount} of ${Object.keys(REFERENCES).length} reference tracks and ${ownVoice} spoken lines found.` : 'Reference tracks by title, or narration named opening1.mp3 to opening10.mp3.'} They stay on this device and are forgotten when the page closes.</small></label>
      {refCount > 0 && <button type="button" onClick={() => setUi({ references: !references })}>Music: {references ? 'Your reference tracks' : 'The game\'s own'}</button>}
    </div>
  );
}

export function LoadingScreen() {
  const { progress, loadingText } = useUi();
  return <div className="screen loading"><p>{loadingText}</p><div className="load" style={{ '--v': progress } as React.CSSProperties}><b /></div></div>;
}

export function TitleScreen() {
  const [more, setMore] = useState<'' | 'set' | 'who'>(''), saved = useUi((s) => s.saved);
  return (
    <div className="screen title">
      <h1>Kingdoms<span>of</span>Ash</h1>
      <p className="chapter">{STORY.chapter}</p>
      <nav>{saved && <button type="button" className="main" autoFocus onClick={() => game.begin(true)}>Continue: {saved}</button>}<button type="button" className={saved ? '' : 'main'} autoFocus={!saved} onClick={() => game.begin()}>{saved ? 'Begin again' : 'Begin'}</button><button type="button" onClick={() => game.replay()}>Hear the opening</button><button type="button" onClick={() => void game.train(true)}>Ashbound trial</button><button type="button" onClick={() => void game.train()}>Training ground</button><button type="button" onClick={() => setMore(more === 'set' ? '' : 'set')}>{more === 'set' ? 'Hide controls' : 'Controls and settings'}</button><button type="button" onClick={() => setMore(more === 'who' ? '' : 'who')}>Credits</button></nav>
      {more === 'set' && <div className="panel"><Controls /><Settings /></div>}
      {more === 'who' && <Credits />}
      <p className="foot">{PHONE ? 'Hold your phone sideways. Best with headphones. On an iPhone, Share, Add to Home Screen fills the screen.' : 'Mouse and keyboard or a gamepad. Best with headphones. Sound begins with your first click or key.'}</p>
    </div>
  );
}

export function PauseScreen() {
  const training = useUi((s) => s.training), goal = useUi((s) => s.objective);
  return (
    <div className="screen paused">
      <div>
        <h2>Paused</h2>{goal && !training && <p className="goal">{goal}</p>}
        <nav><button type="button" className="main" autoFocus onClick={() => game.resume()}>Continue</button><button type="button" onClick={() => void game.train(true)}>{training ? 'Start the Ashbound trial' : 'Ashbound trial'}</button>{training ? <button type="button" onClick={() => game.leaveTraining()}>Leave training</button> : <button type="button" onClick={() => void game.train()}>Training ground</button>}</nav>
        <Settings />
      </div>
      <Controls />
    </div>
  );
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

export const Ended = () => <EndScreen><Credits /></EndScreen>;
