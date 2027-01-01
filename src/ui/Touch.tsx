import { type PointerEvent, type ReactNode, useEffect, useRef } from 'react';
import { CAMERA } from '../config/tuning';
import { game } from '../game';
import type { ActionName } from '../sim/types';
import { fillScreen } from '../state/device';
import { useUi } from '../state/store';

/** How far the thumb goes for a full walk, how far past that is running, and how fast sliding turns the view. */
const RING = 52, RUN = 1.5, LOOK = CAMERA.sensitivity * 2.5;
type Down = PointerEvent<HTMLElement>;
const catchIt = (e: Down) => { e.preventDefault(); e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* already up */ } };

/** Wherever the left thumb lands becomes the middle of the stick. */
function Stick() {
  const ring = useRef<HTMLDivElement>(null), from = useRef<{ id: number; x: number; y: number } | null>(null);
  const move = (e: Down) => {
    const f = from.current, o = ring.current; if (!f || !o || e.pointerId !== f.id) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / RING), t = game.input.touch;
    const on = d > 7; t.x = on ? (dx / d) * k : 0; t.y = on ? (-dy / d) * k : 0; t.run = d > RING * RUN; o.classList.toggle('run', t.run);
    (o.firstElementChild as HTMLElement).style.transform = `translate(${(dx / d) * k * RING}px,${(dy / d) * k * RING}px)`;
  };
  const up = (e: Down) => { if (e.pointerId !== from.current?.id) return; from.current = null; Object.assign(game.input.touch, { x: 0, y: 0, run: false }); const o = ring.current!; o.classList.remove('on', 'run'); o.style.cssText = ''; (o.firstElementChild as HTMLElement).style.transform = ''; };
  return (
    <div className="stickzone" onPointerDown={(e) => { catchIt(e); if (from.current) return; from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; const o = ring.current!; o.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;bottom:auto`; o.classList.add('on'); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div className="stick" ref={ring}><i /></div>
    </div>
  );
}

/** Sliding a finger that began on this element turns the view, so no thumb has to be lifted from a button to aim. */
function useLook() {
  const at = useRef<{ id: number; x: number; y: number } | null>(null);
  return {
    begin: (e: Down) => { at.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; },
    move: (e: Down) => { const a = at.current; if (!a || a.id !== e.pointerId) return; if (game.input.enabled) game.input.look((e.clientX - a.x) * LOOK, (e.clientY - a.y) * LOOK * 0.8); a.x = e.clientX; a.y = e.clientY; },
    end: (e: Down) => { if (at.current?.id !== e.pointerId) return false; at.current = null; return true; },
  };
}
function View() { const l = useLook(); return <div className="lookzone" onPointerDown={(e) => { catchIt(e); l.begin(e); }} onPointerMove={l.move} onPointerUp={l.end} onPointerCancel={l.end} onLostPointerCapture={l.end} />; }

function Button({ name, at, press, hold, letGo, lit, children }: { name: string; at: string; press?: ActionName; hold?: 'block' | 'heavy'; letGo?: () => void; lit?: boolean; children?: ReactNode }) {
  const l = useLook(), up = (e: Down) => { if (!l.end(e)) return; e.currentTarget.classList.remove('down'); if (hold && !letGo) game.input.touch[hold] = false; letGo?.(); };
  // If the button goes away under the thumb, nothing may stay held.
  useEffect(() => () => { if (hold) game.input.touch[hold] = false; }, [hold]);
  return <button type="button" className={`tb ${at} ${lit ? 'lit' : ''}`} aria-label={name} onPointerDown={(e) => { catchIt(e); l.begin(e); e.currentTarget.classList.add('down'); if (press) game.input.press(press); if (hold) game.input.touch[hold] = true; }} onPointerMove={l.move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>{children}<span>{name}</span></button>;
}
const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** The thumbs' side of the screen: drawn only on phones and tablets, and only while Ade can be moved. */
export function Touch() {
  const screen = useUi((s) => s.screen), away = useUi((s) => s.letterbox || !!s.lore), weapon = useUi((s) => s.weapon), prompt = useUi((s) => !!s.prompt && !s.prompt.blocked), power = useUi((s) => s.power), heals = useUi((s) => s.heals), stance = useUi((s) => s.stance), timer = useRef(0);
  useEffect(() => {
    // Players come back from another app to an upright page: the next tap fills the screen again. Nobody fights while the phone is turned or put away.
    const tap = () => { if (useUi.getState().screen !== 'loading') fillScreen(); }, rest = () => { if (document.hidden || window.innerHeight > window.innerWidth) game.pause(); }, no = (e: Event) => e.preventDefault();
    window.addEventListener('pointerup', tap); document.addEventListener('visibilitychange', rest); window.addEventListener('resize', rest); document.addEventListener('gesturestart', no);
    return () => { window.removeEventListener('pointerup', tap); document.removeEventListener('visibilitychange', rest); window.removeEventListener('resize', rest); document.removeEventListener('gesturestart', no); };
  }, []);
  if (screen !== 'playing' || away) return null; const bow = weapon === 'bow';
  return (
    <div className="touch">
      <Stick /><View />
      {bow
        ? <Button key="shoot" name="Shoot" at="a-main" hold="block" letGo={() => { game.input.press('light'); clearTimeout(timer.current); timer.current = window.setTimeout(() => { game.input.touch.block = false; }, 260); }}><Ic d="M4 20 19 5M19 5h-6M19 5v6M4 20l1-5M4 20l5-1" /></Button>
        : <><Button key="strike" name="Strike" at="a-main" press="light"><Ic d="M20 3 9 14M20 3l-2 6-7 7-3-3 7-8ZM6 11l7 7M9 15l-5 5" /></Button>
          <Button key="heavy" name="Heavy" at="a-heavy" press="heavy" hold="heavy"><Ic d="M12 2v13M8 5l4-3 4 3M4 20c2-4 4-5 8-5s6 1 8 5M7 21l2-3M17 21l-2-3" /></Button>
          <Button key="guard" name="Guard" at="a-guard" press="block" hold="block"><Ic d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6Z" /></Button></>}
      <Button name="Dodge" at="a-dodge" press="dodge"><Ic d="M4 7h9a5 5 0 0 1 0 10H8M8 4 4 7l4 3" /></Button>
      <Button name="Jump" at="a-jump" press="jump"><Ic d="M5 20h14M12 16V4M7 9l5-5 5 5" /></Button>
      {prompt && <Button name="Act" at="a-act" press="interact" lit><Ic d="M8 12V6a1.500 1.500 0 0 1 3 0v5-7a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4-2-6-6l-1-2c1-2 3-1 4 1" /></Button>}
      {power >= 0 && <Button name={power > 0 ? `${Math.ceil(power)}` : 'Wrath'} at="a-wrath" press="ability" lit={power === 0}><Ic d="M4 15C6 7 13 3 21 5c-5 2-8 5-10 12-1-2-3-3-7-2Z" /></Button>}
      <Button name="Crouch" at="a-crouch" press="crouch" lit={!!stance}><Ic d="M12 4v10M7 10l5 5 5-5M5 20h14" /></Button>
      {stance ? <Button name="Stone" at="a-hold" press="throw"><Ic d="M6 16l2-7 6-3 5 5-2 7-7 1Z" /></Button> : <Button name="Hold" at="a-hold" press="lock"><Ic d="M12 3v5M12 16v5M3 12h5M16 12h5M12 11v2" /></Button>}
      <Button name={`Drink ${heals}`} at="a-drink" press="heal"><Ic d="M10 3h4M11 3v5c-4 2-5 4-5 7a6 6 0 0 0 12 0c0-3-1-5-5-7V3" /></Button>
      <button type="button" className="tb a-pause" aria-label="Pause" onPointerDown={(e) => { catchIt(e); game.pause(); }}><Ic d="M9 5v14M15 5v14" /></button>
    </div>
  );
}
