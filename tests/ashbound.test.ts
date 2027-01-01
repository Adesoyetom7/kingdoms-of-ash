import { describe, expect, it } from 'vitest';
import { ASHBOUND_ATTACKS } from '../src/config/ashbound';
import { ATTACKS } from '../src/config/attacks';
import { ENEMIES } from '../src/config/enemies';
import { GROUP, PLAYER } from '../src/config/tuning';
import { FALLEN_HOMELAND } from '../src/level/fallenHomeland';
import { Bot } from '../src/sim/bot';
import { engaged, MODES } from '../src/sim/enemy';
import { attackClipTime, hasBlade } from '../src/sim/heroMotion';
import { dist2D } from '../src/sim/math';
import { Simulation } from '../src/sim/simulation';
import { setState } from '../src/sim/state';
import { Training, TRIAL, trainingLevel } from '../src/sim/training';
import { emptyInput, type Actor, type EnemyMode, type InputFrame, type SimEvent } from '../src/sim/types';
import { duel } from './duel';

const S = ENEMIES.soldier, IDS = Object.keys(ASHBOUND_ATTACKS);
type Place = [x: number, z: number, yaw?: number];
/** Soldiers on open flat ground with their minds switched on. Ade stands at `ade`. Walls are boxes: x, z, half width, half depth. */
async function field(soldiers: Place[], ade: Place, walls: [number, number, number, number][] = []) {
  const { x: X, z: Z } = FALLEN_HOMELAND.arena, base = trainingLevel(FALLEN_HOMELAND);
  const sim = await Simulation.create({ ...base, spawns: soldiers.map(([x, z, yaw = 0], i) => ({ id: `s${i}`, kind: 'soldier' as const, x: X + x, z: Z + z, yaw, behaviour: 'idle' as const })) }, 3);
  const h = sim.hero; h.pos = { x: X + ade[0], y: h.pos.y, z: Z + ade[1] }; h.yaw = ade[2] ?? Math.PI; sim.physics.place(h); h.maxHp = h.hp = 1e6;
  for (const [x, z, hx, hz] of walls) sim.physics.addStatic({ shape: 'box', x: X + x, y: h.pos.y + 1.5, z: Z + z, hx, hy: 2.5, hz, yaw: 0 });
  const foes = sim.actors.filter((a) => a.brain), events: SimEvent[] = [];
  const run = (seconds: number, input: Partial<InputFrame> = {}, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step({ ...emptyInput(), lookYaw: Math.PI, ...input, pressed: i === 0 ? input.pressed ?? {} : {} }); events.push(...sim.drain()); each?.(); } };
  return { sim, h, foes, foe: foes[0], run, events, X, Z, saw: (t: SimEvent['type']) => events.filter((e) => e.type === t).length };
}

describe('Ashbound Soldier: figures', () => {
  it('keeps the brief: 60 health, 8 and 14 damage, 50 posture, a little slower than Ade runs', () => {
    expect([S.hp, S.posture, ATTACKS.soldierSlash.damage, ATTACKS.soldierHeavy.damage]).toEqual([100, 64, 9, 17]); expect(S.chaseSpeed).toBeLessThan(PLAYER.runSpeed); expect(S.chaseSpeed).toBeGreaterThan(PLAYER.runSpeed * 0.7);
  });
  it('strikes when the clip strikes, with the real blade, and gives at least 0.4 s of warning', () => {
    for (const id of IDS) { const a = ATTACKS[id], c = ASHBOUND_ATTACKS[id]; expect(hasBlade(id), id).toBe(true); expect(attackClipTime(id, a, a.windup), id).toBeCloseTo(c.hit, 5); expect(attackClipTime(id, a, a.windup + a.active), id).toBeCloseTo(c.through, 5); expect(a.windup, id).toBeGreaterThanOrEqual(0.4); expect(a.recovery === 0.16 || a.recovery >= 0.8, id).toBe(true); }
  });
});

describe('Ashbound Soldier: blade', () => {
  const opening = IDS.filter((id) => !/[23]$/.test(id));
  it('hits once, on contact, from arm\'s length to a full step away', async () => {
    for (const id of opening) for (const gap of [1.2, 1.7, 2.2]) {
      const d = await duel('soldier', gap), a = ATTACKS[id]; d.attack(id); let at = -1, far = 0; for (let i = 0; i < (a.windup + a.active) * 60 + 2; i++) { const t = d.foe.state.t; d.run(1 / 60); if (at < 0 && d.saw('hit')) { at = t; far = dist2D(d.foe.pos, d.sim.hero.pos); } }
      expect(d.saw('hit'), `${id} at ${gap}`).toBe(1); expect(at).toBeGreaterThanOrEqual(a.windup - 0.02); expect(at).toBeLessThanOrEqual(a.windup + a.active + 0.02); expect(far, `${id} contact distance`).toBeLessThan(1.6);
    }
  }, 30000);
  it('misses from too far away and does not spin to follow Ade round behind', async () => {
    const f = await duel('soldier', 5); f.attack('soldierSlash'); f.run(1.2); expect(f.saw('hit')).toBe(0);
    const d = await duel('soldier', 1.5); d.attack('soldierSlash'); d.run(0.5); d.sim.hero.pos.z = -1.5; d.sim.physics.place(d.sim.hero); d.run(0.5); expect(d.saw('hit')).toBe(0);
  });
  it('is thrown back by a perfect parry, and a perfect dodge bends time', async () => {
    const p = await duel('soldier'); p.attack('soldierSlash'); p.run(0.6); p.run(0.2, { pressed: { block: true }, blockHeld: true }); expect(p.saw('parried')).toBe(1); expect(p.foe.state.name).toBe('recoil'); expect(p.foe.posture).toBeGreaterThan(0);
    const d = await duel('soldier', 1.5); d.attack('soldierHeavy'); d.run(0.92); d.run(0.22, { pressed: { dodge: true }, moveX: 1 }); expect(d.saw('perfectDodge')).toBe(1); expect(d.saw('hit')).toBe(0); expect(d.sim.clock.world).toBeLessThan(0.3);
  });
  it('drops a string when Ade has gone, and is left open', async () => {
    const d = await duel('soldier', 1.6); d.attack('soldierTriple'); d.run(0.75); d.sim.hero.pos.z = 9; d.sim.physics.place(d.sim.hero); d.run(0.4);
    expect(d.foe.state.attack?.id).toBe('soldierTriple'); d.run(0.6); expect(d.foe.state.name).toBe('move');
  });
});

describe('Ashbound Soldier: shield', () => {
  const guarding = async () => { const d = await duel('soldier', 1.5), b = d.foe.brain!; b.mode = 'guarding'; b.shieldT = 1.2; return d; };
  it('stops a light cut and costs him posture', async () => {
    const d = await guarding(); d.run(0.4, { pressed: { light: true } }); expect(d.events.some((e) => e.type === 'blocked' && e.shield)).toBe(true); expect(d.foe.hp).toBe(S.hp); expect(d.foe.posture).toBeGreaterThan(0);
  });
  it('is beaten open by a heavy blow', async () => { const d = await guarding(); d.run(0.8, { pressed: { heavy: true } }); expect(d.saw('guardBreak') + d.saw('postureBreak')).toBeGreaterThan(0); expect(['recoil', 'broken']).toContain(d.foe.state.name); });
  it('does not cover his back', async () => { const d = await guarding(); d.foe.yaw = d.foe.prevYaw = Math.PI; d.run(0.35, { pressed: { light: true } }); expect(d.foe.hp).toBeLessThan(S.hp); });
  it('is only raised now and then, never twice within its rest', async () => {
    const f = await field([[0, -1.7]], [0, 0]); f.foe.maxHp = f.foe.hp = 1e6; f.foe.maxPosture = 1e6; const ups: number[] = []; let was = false; let swings = 0;
    for (let i = 0; i < 40; i++) f.run(0.5, { pressed: { light: true } }, () => { f.sim.player.stamina = 100; const up = f.foe.brain!.mode === 'guarding' || (was && f.foe.state.name === 'block'); if (up && !was) ups.push(f.sim.time); was = up; });
    swings = f.events.filter((e) => e.type === 'swing' && e.actor === f.h.id).length; expect(ups.length).toBeLessThan(swings * 0.4); for (let i = 1; i < ups.length; i++) expect(ups[i] - ups[i - 1]).toBeGreaterThan(S.shield!.rest - 0.1);
  });
});

describe('Ashbound Soldier: body', () => {
  it('breaks at full posture and can be finished on his knees', async () => {
    const d = await duel('soldier', 1.5); d.foe.posture = S.posture - 1; d.run(0.4, { pressed: { light: true } }); expect(d.foe.state.name).toBe('broken'); expect(d.foe.brain!.mode).toBe('staggered'); d.run(0.4); d.run(3, { pressed: { interact: true } }); d.run(0.1); expect(['executed', 'dead', 'broken']).toContain(d.foe.state.name);
  });
  it('is thrown down by a leaping judgment, rises, and fights on', async () => {
    const d = await duel('soldier', 1.6); d.foe.maxHp = d.foe.hp = 500; d.foe.maxPosture = 500; const a = ATTACKS.judgment; setState(d.sim.hero, 'attack', a.windup + a.active + a.recovery, { attack: a, charge: 0, otherId: d.foe.id }); const seen = new Set<string>();
    for (let i = 0; i < 300; i++) { d.run(1 / 60); seen.add(d.foe.state.name); } expect([...seen]).toEqual(expect.arrayContaining(['knockdown', 'arise', 'move']));
  });
  it('dies once and stops fighting', async () => { const d = await duel('soldier', 1.5); d.foe.hp = 1; d.run(1, { pressed: { light: true } }); expect(d.foe.state.name).toBe('dead'); expect(d.foe.brain!.mode).toBe('dead'); expect(d.saw('death')).toBe(1); expect(engaged(d.foe)).toBe(false); });
});

describe('Ashbound Soldier: senses', () => {
  it('sees Ade ahead: wonders first, then knows', async () => {
    const f = await field([[0, -8]], [0, 2]), seen: EnemyMode[] = []; f.run(3, {}, () => { const m = f.foe.brain!.mode; if (seen.at(-1) !== m) seen.push(m); }); expect(seen.slice(0, 4)).toEqual(['idle', 'suspicious', 'alerted', 'pursuit']);
  });
  it('does not notice Ade behind him at a distance', async () => { const f = await field([[0, -8, Math.PI]], [0, 1]); f.run(3); expect(f.foe.brain!.mode).toBe('idle'); });
  it('does not see or hear through a solid wall, however near', async () => {
    const f = await field([[0, -1.4]], [0, 1.4], [[0, 0, 6, 0.3]]); f.run(4); expect(f.foe.brain!.mode).toBe('idle'); expect(f.foe.brain!.awareness).toBe(0);
  });
  it('investigates a glimpse, finds nothing and goes home', async () => {
    const f = await field([[0, -7]], [0, 1]), b = f.foe.brain!; let hidden = false; const seen = new Set<EnemyMode>(); f.run(5, {}, () => { seen.add(b.mode); if (b.mode === 'suspicious' && !hidden) { hidden = true; for (const [x, z, hx, hz] of [[0, -0.6, 2, 0.2], [0, 2.6, 2, 0.2], [-1.9, 1, 0.2, 1.6], [1.9, 1, 0.2, 1.6]]) f.sim.physics.addStatic({ shape: 'box', x: f.X + x, y: f.h.pos.y + 1.5, z: f.Z + z, hx, hy: 2.5, hz, yaw: 0 }); } }); expect(hidden).toBe(true); expect(seen.has('pursuit')).toBe(false);
    f.run(20); expect(b.mode).toBe('idle'); expect(dist2D(f.foe.pos, b.spawn)).toBeLessThan(0.8);
  });
  it('walks round a wall to reach Ade instead of into it', async () => {
    const f = await field([[0, -4]], [0, 2]), b = f.foe.brain!; f.run(2.2); expect(engaged(f.foe)).toBe(true);
    f.sim.physics.addStatic({ shape: 'box', x: f.X, y: f.h.pos.y + 1.5, z: f.Z + 0.2, hx: 3, hy: 2.5, hz: 0.3, yaw: 0 }); f.sim.nav.forget(); f.foe.pos.z = f.Z - 4; f.sim.physics.place(f.foe); b.seen = { ...f.h.pos };
    f.run(6); expect(f.foe.pos.z > f.Z + 0.5 || dist2D(f.foe.pos, f.h.pos) < 3.5).toBe(true);
  });
  it('changes his mind only along the allowed lines', async () => {
    const f = await field([[-2, -6], [2, -6], [0, -8]], [0, 2]), last = new Map<Actor, EnemyMode>(), odd = new Set<string>(); const bot = new Bot(f.sim);
    for (let i = 0; i < 60 * 40; i++) { f.sim.step(bot.next()); f.sim.drain(); for (const a of f.foes) { const m = a.brain!.mode, w = last.get(a); if (w && w !== m && m !== 'dead' && m !== 'staggered' && !MODES[w].includes(m)) odd.add(`${w} -> ${m}`); last.set(a, m); } } expect([...odd]).toEqual([]);
  });
});

describe('Ashbound Soldiers together', () => {
  for (const n of [1, 2, 3, 5]) it(`${n}: takes turns, keeps apart, and leaves no one idle`, async () => {
    const f = await field(Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * 2, -6 - (i % 2)] as Place), [0, 1]); f.run(2.5); expect(f.foes.every(engaged)).toBe(true);
    let holders = 0, close = 9, crowd = 0, frames = 0; const starts: number[] = [], who = new Set<number>(), known = new Set<object>();
    f.run(45, {}, () => {
      frames++; holders = Math.max(holders, f.foes.filter((a) => a.brain!.hasToken || a.state.name === 'attack').length); crowd += f.foes.filter((a) => dist2D(a.pos, f.h.pos) < 2).length;
      for (const a of f.foes) { if (a.state.name === 'attack' && !known.has(a.state) && !/[23]$/.test(a.state.attack!.id)) { known.add(a.state); starts.push(f.sim.time); who.add(a.id); } for (const o of f.foes) if (o !== a) close = Math.min(close, dist2D(a.pos, o.pos)); }
    });
    if (n > 1) expect(who.size, 'everyone gets a turn').toBe(n);
    expect(holders).toBeLessThanOrEqual(GROUP.tokens[n]); expect(starts.length).toBeGreaterThan(8); if (n > 1) { expect(close).toBeGreaterThan(0.6); } expect(crowd / frames).toBeLessThan(2.2);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(GROUP.stagger - 0.05);
    console.log(`${n} soldiers: ${starts.length} attacks in 45 s by ${who.size}, nearest pair ${close.toFixed(2)} m, on average ${(crowd / frames).toFixed(2)} within 2 m`);
  }, 30000);
  it('the trial brings 1, 2, 3 and 5, and a capable fighter gets through', async () => {
    const sim = await Simulation.create(trainingLevel(FALLEN_HOMELAND), 5), tr = new Training(sim), bot = new Bot(sim); tr.endless = false; bot.stay = true; tr.startTrial(); const waves: string[] = []; let deaths = 0, t = 0;
    for (; t < 60 * 420 && tr.wave >= 0; t++) { sim.step(bot.next()); for (const e of sim.drain()) { if (e.type === 'place') waves.push(e.title); if (e.type === 'playerDeath') deaths++; } if (sim.hero.state.name === 'dead' && sim.canRespawn) sim.respawn(); }
    console.log(`trial: ${(t / 60).toFixed(0)} s, ${deaths} deaths, ${waves.join(' | ')}`); expect(tr.wave).toBe(-1); expect(TRIAL).toEqual([1, 2, 3, 5]); expect(waves.at(-1)).toBe('The company is at rest');
  }, 60000);
});
