import { useEffect, type ReactNode } from 'react';
import { STORY, STORY_TEXTS, type StoryText } from '../config/story';
import { game } from '../game';
import { useUi } from '../state/store';

const Fill = ({ d, o = 1 }: { d: string; o?: number }) => <path d={d} opacity={o} />;
/** Quiet shapes behind the words, cut like a shadow play: a broken crown, old trees, a watched road, a shield, a shrine, a wood that leans in. Drawn on 1600 by 900. */
const ART: Record<StoryText['art'], ReactNode> = {
  crown: <><circle cx="800" cy="560" r="250" className="glow" /><g className="far">{Array.from({ length: 13 }, (_, i) => { const a = (i - 6) * 0.215, x = 800 + Math.sin(a) * 300, y = 600 - Math.cos(a) * 300, h = i === 8 ? 40 : i === 9 ? 15 : 150 - Math.abs(i - 6) * 9; return <Fill key={i} d={`M${x - 17} ${y + 30}L${x + Math.sin(a) * h} ${y - Math.cos(a) * h}L${x + 17} ${y + 30}Z`} />; })}<Fill d="M470 640Q800 530 1130 640L1110 740Q800 640 490 740Z" /></g><g className="near"><Fill d="M0 900V800Q180 740 380 790T820 800T1260 780T1600 810V900Z" /></g></>,
  wood: <><g className="far">{[120, 340, 520, 1010, 1190, 1420].map((x, i) => <Fill key={x} d={`M${x} 900L${x + 12} ${420 + (i % 3) * 60}L${x - 90} ${330 + (i % 3) * 40}Q${x + 20} ${250 + (i % 2) * 40} ${x + 170} ${330 + (i % 3) * 50}L${x + 34} ${430 + (i % 3) * 60}L${x + 46} 900Z`} />)}</g><circle cx="770" cy="770" r="120" className="glow" /><g className="near"><Fill d="M660 800L770 620L880 800Z" /><Fill d="M0 900V790Q260 760 520 800T1080 796T1600 780V900Z" /><Fill d="M-20 900L30 420Q-60 300 -40 180Q140 210 330 130Q210 250 110 430L130 900Z" /><Fill d="M1470 900L1500 380Q1380 260 1260 190Q1450 210 1620 120V900Z" /></g></>,
  road: <><circle cx="1010" cy="430" r="170" className="glow" /><g className="far"><Fill d="M0 620L210 560L330 600L520 520L690 590L900 560L1180 610L1600 560V900H0Z" /><Fill d="M1120 610V300L1140 260L1160 300V280L1185 230L1210 280V300L1230 260L1250 300V610Z" /></g><g className="near"><Fill d="M0 900V700L420 690L690 900Z" /><Fill d="M1600 900V660L1330 680L960 900Z" />{[470, 560, 1120, 1210].map((x, i) => <Fill key={x} d={`M${x} ${730 - (i % 2) * 24}q0-46 13-50q-7-20 6-22q13 2 6 22q13 4 13 50ZM${x + 42} ${740 - (i % 2) * 24}L${x + 46} ${590 - (i % 2) * 24}l3 0L${x + 47} ${740 - (i % 2) * 24}Z`} />)}</g></>,
  iron: <><circle cx="800" cy="450" r="260" className="glow" /><g className="far">{[-3, -2, -1, 1, 2, 3].map((i) => <Fill key={i} d={`M${800 + i * 150 - 5} 900L${800 + i * 130} 200l-14-20l17-60l17 60l-14 20L${800 + i * 150 + 5} 900Z`} />)}</g><g className="near"><path fillRule="evenodd" d="M800 170Q980 250 1000 450Q980 680 800 790Q620 680 600 450Q620 250 800 170ZM800 360a90 90 0 1 0 .1 0ZM800 395a55 55 0 1 1-.1 0Z" /><Fill d="M0 900V820Q400 780 800 820T1600 810V900Z" /></g></>,
  shrine: <><circle cx="800" cy="470" r="230" className="glow" /><g className="far"><path fillRule="evenodd" d="M470 800V330L560 300V250H1040V300L1130 330V800ZM640 800V500Q640 360 800 320Q960 360 960 500V800Z" /></g><g className="near"><Fill d="M792 700L796 420L800 400L804 420L808 700L830 706V716H804V770H796V716H770V706Z" /><Fill d="M560 800H1040V830H1100V860H1160V900H440V860H500V830H560Z" /><Fill d="M250 900V470Q255 400 300 390Q300 340 325 335Q350 340 350 390Q395 400 400 470V900ZM1200 900V470Q1205 400 1250 390Q1250 340 1275 335Q1300 340 1300 390Q1345 400 1350 470V900Z" /></g></>,
  forest: <><circle cx="800" cy="500" r="200" className="glow green" /><g className="far">{Array.from({ length: 11 }, (_, i) => { const x = 60 + i * 148; return <Fill key={i} d={`M${x} 900Q${x + 26} 500 ${x - 20 + (i % 3) * 20} ${120 + (i % 4) * 60}Q${x + 50} 480 ${x + 44} 900Z`} />; })}</g><g className="near"><Fill d="M0 900V0H170Q90 260 210 470Q130 560 260 900ZM1600 900V0H1430Q1510 250 1390 450Q1480 580 1330 900Z" /><Fill d="M0 900V830Q420 760 800 830T1600 820V900Z" /></g></>,
};

/** A page of the story: words that come one at a time over a still picture. Space or Enter brings the next, Escape skips to the end. */
export function StoryScreen() {
  const st = useUi((s) => s.story), id = st?.id;
  useEffect(() => {
    if (!id) return; const f = (e: KeyboardEvent) => { if (e.repeat) return; if (['Space', 'Enter', 'KeyE'].includes(e.code)) { e.preventDefault(); game.nextLine(); } if (e.code === 'Escape') { e.preventDefault(); game.skipStory(); } if (e.code === 'KeyR') { e.preventDefault(); game.restartStory(); } };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [id]);
  if (!st) return null; const S = STORY_TEXTS[st.id], n = st.shown, first = Math.max(0, n - 3);
  return (
    <div className={`screen story ${S.art}`} key={st.id}>
      <svg className="art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{ART[S.art]}</svg>
      <div className="motes" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ left: `${(i * 61) % 100}%`, animationDelay: `${-i * 1.7}s`, animationDuration: `${13 + (i % 5) * 3}s` }} />)}</div>
      {st.title && S.title ? <header className="act" key="t"><p>{S.title.over}</p><h1>{S.title.main}</h1></header>
        : <div className="lines" aria-live="polite">{S.lines.slice(first, n).map((l, i) => <p key={first + i} className={first + i === n - 1 ? 'now' : ''}>{l}</p>)}</div>}
      <nav><button type="button" onClick={() => game.nextLine()}><kbd>Space</kbd>{st.id === 'whispering' && n >= S.lines.length ? 'End the chapter' : 'Continue'}</button>{!st.title && <button type="button" className="quiet" onClick={() => game.skipStory()}><kbd>Esc</kbd>Skip</button>}{(n > 1 || st.title) && <button type="button" className="quiet" onClick={() => game.restartStory()}><kbd>R</kbd>From the start</button>}</nav>
      {game.narrated(st.id) && <p className="standin">Temporary narration</p>}
    </div>
  );
}

/** The end of the chapter, and the name of the next. */
export function EndScreen({ children }: { children: ReactNode }) {
  return <div className="screen ended"><p className="over">{STORY.completeTitle}</p><h1 className="whole">{STORY.complete}</h1><div className="rule" /><p className="over">{STORY.nextTitle}</p><h2>{STORY.next}</h2><nav><button type="button" className="main" onClick={() => location.reload()}>Return to the title</button></nav>{children}</div>;
}
