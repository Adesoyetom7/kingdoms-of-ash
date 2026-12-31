import { useEffect, useMemo, useState } from 'react';
import type { EnemyKind } from '../config/enemies';
import type { SocketSpec } from '../config/weapons';
import { game } from '../game';
import { DRILLS } from '../sim/training';
import { setUi, useUi } from '../state/store';

/** Ade's state, clip, playback time, stamina and combat state. The game writes the text straight into the element. */
export function ReadOut() {
  const on = useUi((s) => s.debug && (s.screen === 'playing' || s.screen === 'paused') && s.opening < 0);
  return on ? <pre className="readout" aria-label="Read-out" ref={(e) => { game.readout = e; }} /> : null;
}

const NAMES: Record<string, string> = {
  soldier: 'Ashbound Soldier', brute: 'Corrupted Brute', guardian: 'Exiled Guardian', still: 'Stand still', free: 'Fight freely',
  soldierSlash: 'Slash', soldierDouble: 'Double cut', soldierHeavy: 'Heavy swing', soldierTriple: 'Three cuts', bruteSweep: 'Sweep', bruteBackhand: 'Backhand', bruteSlam: 'Slam (perilous)', eliteCut1: 'Three cuts', eliteDelay: 'Delayed cut', eliteThrust: 'Thrust (perilous)',
};
const Pick = <T extends string | number>({ label, value, of, onPick }: { label: string; value: T; of: [T, string][]; onPick: (v: T) => void }) => (
  <fieldset><legend>{label}</legend>{of.map(([v, n]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{n}</button>)}</fieldset>
);

function SwordFit() {
  const start = useMemo(() => { const s = game.swordSpec; return { p: s.position.map((x) => +(x * 100).toFixed(2)), t: [...(s.turn ?? [0, 0, 0])], k: s.scale ?? 1 }; }, []);
  const [f, setF] = useState(start), spec: SocketSpec = { ...game.swordSpec, position: f.p.map((x) => +(x / 100).toFixed(4)) as SocketSpec['position'], turn: f.t as SocketSpec['position'], scale: f.k };
  useEffect(() => { game.fitSword(spec); });
  const put = (k: 'p' | 't', i: number, v: number) => setF({ ...f, [k]: f[k].map((x, n) => (n === i ? v : x)) });
  const text = `position: [${spec.position.join(', ')}], turn: [${f.t.join(', ')}], scale: ${f.k}`;
  const row = (name: string, v: number, min: number, max: number, step: number, unit: string, on: (v: number) => void) => <label key={name}><span>{name}</span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} /><output>{v}{unit}</output></label>;
  return (
    <section className="fit" ref={(e) => { if (e && !e.dataset.seen) { e.dataset.seen = '1'; e.scrollIntoView({ block: 'end' }); } }}><h3>Sword in hand</h3>
      {['Across the palm', 'Along the fingers', 'Out of the palm'].map((n, i) => row(n, f.p[i], -15, 20, 0.1, ' cm', (v) => put('p', i, v)))}
      {['Tip toward or away', 'Tip left or right', 'Roll in the grip'].map((n, i) => row(n, f.t[i], -90, 90, 1, '°', (v) => put('t', i, v)))}
      {row('Size', f.k, 0.8, 1.2, 0.01, '×', (k) => setF({ ...f, k }))}
      <p className="note">To keep a hold, send me this line or paste it into <code>hand</code> in src/config/weapons.ts:</p><input className="code" readOnly value={text} onFocus={(e) => e.target.select()} aria-label="Values to keep" />
      <button type="button" onClick={() => setF(start)}>Reset the hold</button>
    </section>
  );
}

/** Practice controls. The game keeps running behind it. */
export function Workbench() {
  const on = useUi((s) => s.bench && s.training && s.screen === 'playing'), d = useUi((s) => s.drills), debug = useUi((s) => s.debug), lines = useUi((s) => s.lines), [fit, setFit] = useState(false);
  if (!on) return null;
  const flag = (k: 'endless' | 'tireless' | 'weakened', name: string) => <button type="button" aria-pressed={d[k]} onClick={() => game.setDrills({ [k]: !d[k] })}>{name}</button>;
  return (
    <aside className="bench" aria-label="Training ground">
      <header><h2>Training ground</h2><button type="button" onClick={() => game.bench(false)}><kbd>T</kbd>Close</button></header>
      <fieldset><legend>Ashbound trial</legend><button type="button" onClick={() => game.trial()}>Fight 1, then 2, 3 and 5 soldiers</button></fieldset>
      <Pick label="Foe" value={d.kind} of={(['soldier', 'brute', 'guardian'] as EnemyKind[]).map((k) => [k, NAMES[k]])} onPick={(kind) => game.setDrills({ kind })} />
      <Pick label="How many" value={d.count} of={[[0, 'None'], [1, '1'], [2, '2'], [3, '3'], [5, '5']]} onPick={(count) => game.setDrills({ count })} />
      <Pick label="What they do" value={d.drill ?? 'free'} of={['still', ...DRILLS[d.kind], 'free'].map((k) => [k, NAMES[k]])} onPick={(k) => game.setDrills({ drill: k === 'free' ? null : k })} />
      <Pick label="Speed of play" value={d.speed} of={[[1, 'Full'], [0.5, 'Half'], [0.2, 'One fifth'], [0.05, 'Crawl']]} onPick={(speed) => game.setDrills({ speed })} />
      <fieldset><legend>Ade</legend>{flag('endless', 'Endless health')}{flag('tireless', 'Endless stamina')}{flag('weakened', 'Badly wounded')}</fieldset>
      <fieldset><legend>Set up</legend><button type="button" onClick={() => game.training?.knockDown()}>Knock Ade down</button><button type="button" onClick={() => game.training?.breakFoe()}>Break the foe</button><button type="button" onClick={() => game.training?.reset()}>Reset</button></fieldset>
      <fieldset><legend>Show</legend><button type="button" aria-pressed={debug} onClick={() => setUi({ debug: !debug })}>Read-out</button><button type="button" aria-pressed={lines} onClick={() => setUi({ lines: !lines })}>Blade and bodies</button><button type="button" aria-pressed={fit} onClick={() => setFit(!fit)}>Sword fitting</button></fieldset>
      {fit && <SwordFit />}
      <p className="note">Keys still work here. Drag the view to turn it.</p>
    </aside>
  );
}
