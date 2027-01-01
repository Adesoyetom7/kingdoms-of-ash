import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Director, type Facts } from '../src/audio/director';
import { Soundtrack } from '../src/audio/soundtrack';
import { MUSIC_CUES, MUSIC_RULES as M, REFERENCES, type MusicState } from '../src/config/music';
import { MUSIC } from '../src/config/musicBank';

const calm: Facts = { told: null, dead: false, fight: false, boss: false, rage: false, turning: false, threat: false, holy: false };
const go = (d: Director, s: number, f: Partial<Facts> = {}) => { for (let i = 0; i < Math.round(s * 20); i++) d.update(0.05, { ...calm, ...f }); return d.state; };
describe('what the music should be', () => {
  it('follows a fight in and out, and does not flicker when a fight pauses', () => {
    const d = new Director(); expect(go(d, 1)).toBe('explore'); expect(go(d, 0.1, { fight: true })).toBe('combat'); expect(go(d, M.calm - 0.5)).toBe('combat'); expect(go(d, 1, { fight: true })).toBe('combat'); expect(go(d, M.calm + 0.2)).toBe('explore');
  });
  it('holds danger and peace for a while before changing its mind', () => { const d = new Director(); go(d, M.settle + 1); expect(go(d, 0.1, { threat: true })).toBe('danger'); expect(go(d, M.settle - 1)).toBe('danger'); expect(go(d, 2)).toBe('explore'); });
  it('rises through a great fight, falls away as he changes, and gives Wrath its moment', () => {
    const d = new Director(), b = { fight: true, boss: true }; expect(go(d, 1, b)).toBe('boss'); d.unleash(); expect(go(d, 1, b)).toBe('wrath'); expect(go(d, M.wrath, b)).toBe('boss'); d.unleash(); go(d, 1, b); expect(go(d, 0.1, { ...b, turning: true })).toBe('turn'); expect(go(d, 1, { ...b, rage: true })).toBe('bossRage');
    d.win(30); expect(go(d, 2)).toBe('victory'); expect(go(d, 31)).toBe('explore');
  });
  it('is told by the story, stops for death, and carries nothing into the next life', () => { const d = new Director(); d.unleash(); go(d, 1, { fight: true }); expect(go(d, 1, { dead: true, fight: true })).toBe('defeat'); d.reset(); expect(go(d, 0.1, { holy: true })).toBe('ancestors'); expect(go(d, 0.1, { told: 'opening', fight: true })).toBe('opening'); });
});

describe('the files', () => {
  it('there is a recording for every state that sounds, and every reference has its place', () => {
    for (const c of Object.values(MUSIC_CUES)) { if (c.own) { expect(existsSync(`public/audio/music/${c.own}.mp3`), c.own).toBe(true); expect(MUSIC[c.own][0]).toBeGreaterThan(10); } if (c.reference) expect(REFERENCES[c.reference]).toBeTruthy(); }
    for (const r of Object.keys(REFERENCES)) expect(Object.values(MUSIC_CUES).some((c) => c.reference === r), r).toBe(true);
  });
  it('no reference recording is in what is published', () => { const names = readdirSync('public', { recursive: true }).map(String); for (const r of Object.keys(REFERENCES)) expect(names.some((n) => n.includes(r)), r).toBe(false); expect(readFileSync('.gitignore', 'utf8')).toContain('reference-audio/'); });
});

describe('the music player', () => {
  let now = 0, live: { buffer?: unknown; end: number; onended?: () => void }[] = [], got: string[] = [], missing = false;
  const param = () => ({ value: 0, setValueAtTime(v: number) { this.value = v; }, setValueCurveAtTime(c: Float32Array) { this.value = c[c.length - 1]; }, setTargetAtTime(v: number) { this.value = v; }, cancelScheduledValues() { /* none */ }, linearRampToValueAtTime(v: number) { this.value = v; } });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect(x: unknown) { return x; }, disconnect() { /* none */ } });
  const ctx = { get currentTime() { return now; }, createGain: node, createBiquadFilter: node, decodeAudioData: async () => ({ duration: 60 }), createBufferSource: () => { const s = { ...node(), end: Infinity, start() { live.push(s); }, stop(t: number) { s.end = t; }, onended: undefined as (() => void) | undefined }; return s; } } as unknown as BaseAudioContext;
  const pass = (s: number) => { now += s; for (const x of live.filter((l) => l.end <= now)) { live.splice(live.indexOf(x), 1); x.onended?.(); } };
  const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  beforeEach(() => { now = 0; live = []; got = []; missing = false; vi.stubGlobal('fetch', async (u: string) => { got.push(u); return { ok: !missing, arrayBuffer: async () => new ArrayBuffer(8) }; }); });
  const make = (keep = 230) => { const miss: (MusicState | null)[] = []; return { miss, t: new Soundtrack(ctx, node() as unknown as AudioNode, keep, (s) => miss.push(s)) }; };

  it('never sounds more than two at once, and comes to rest on one', async () => { const { t } = make(); for (const s of ['menu', 'explore', 'combat', 'boss', 'wrath', 'boss', 'explore'] as const) { await t.to(s); await settle(); pass(0.1); expect(live.length, s).toBeLessThanOrEqual(2); } pass(10); expect(live.length).toBe(1); expect(t.playing?.state).toBe('explore'); });
  it('does nothing when asked for what is playing', async () => { const { t } = make(); await t.to('combat'); await settle(); const one = live[0]; await t.to('combat'); await settle(); expect(live).toEqual([one]); });
  it('the last thing asked for wins, however quickly the asking changes', async () => { const { t } = make(); void t.to('explore'); void t.to('combat'); void t.to('defeat'); await settle(); expect(live.length).toBe(1); expect(t.playing?.state).toBe('defeat'); });
  it('fetches only what is playing and what is likely next, once, and keeps to its budget', async () => { const { t } = make(120); await t.to('menu'); await settle(); expect(got.length).toBeLessThanOrEqual(2); for (const s of ['explore', 'danger', 'combat', 'boss', 'bossRage', 'emotional', 'ancestors'] as const) { await t.to(s); await settle(); pass(5); } expect(t.held).toBeLessThanOrEqual(180); expect(new Set(got).size).toBe(got.length); });
  it('lets the composer stand in when a file cannot be had, and takes over again when one can', async () => { const { t, miss } = make(); missing = true; await t.to('explore'); await settle(); expect(miss.at(-1)).toBe('explore'); missing = false; await t.to('combat'); await settle(); expect(miss.at(-1)).toBe(null); expect(live.length).toBe(1); });
});
