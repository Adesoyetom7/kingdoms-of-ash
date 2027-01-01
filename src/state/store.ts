import { create } from 'zustand';
import type { Arm } from '../config/arsenal';
import type { EnemyKind } from '../config/enemies';
import { QUALITY, type Quality } from '../config/quality';
import type { Drill } from '../sim/training';

export type Screen = 'loading' | 'title' | 'playing' | 'story' | 'paused' | 'dead' | 'ended';
export interface Subtitle { who?: string; text: string; id: number }
export interface LockInfo { x: number; y: number; visible: boolean }

/** Only what the interface draws. The game never reads its own state from here. */
export interface UiState {
  screen: Screen; progress: number; loadingText: string;
  hp: number; stamina: number; /** Blessed: both bars are longer. */ blessed: boolean; /** Seconds until Ancestral Wrath returns, 0 when it is ready, -1 before he has it. */ power: number; heals: number; focus: boolean; exhausted: boolean;
  prompt: { text: string; blocked: boolean } | null;
  objective: string; /** How many of how many, when the objective is a number of things. */ count: string; /** The objective that has just been met. */ done: { text: string; id: number } | null; subtitle: Subtitle | null;
  /** The page of story being read: which one, how many of its lines have come, and whether its title is up. */
  story: { id: string; shown: number; title: boolean } | null; /** A saved journey: where it stands. */ saved: string | null; narration: boolean; markers: boolean;
  place: { title: string; subtitle: string } | null;
  hint: { title: string; body: string } | null;
  lore: { title: string; body: string[] } | null;
  weapon: Arm; owned: string; arrows: number; stance: '' | 'low' | 'hidden'; fighting: boolean;
  boss: { name: string; hp: number; posture: number; phase: number; /** Where each change comes, as shares of its health. */ marks: readonly number[] } | null;
  nameCard: { name: string; line: string } | null;
  letterbox: boolean; toast: string | null; hurt: number; fps: number; showFps: boolean;
  quality: Quality; shake: number; volume: number; /** How dark a cutscene has gone, and whether it is waiting for a second press to skip. */ dark: number; skip: boolean; /** The narration being heard is a stand-in. */ standIn: boolean; music: number;
  /** Practice in the training ground, its panel, and the read-out that can be opened anywhere. */
  training: boolean; bench: boolean; debug: boolean; lines: boolean;
  drills: { kind: EnemyKind; count: number; drill: Drill; endless: boolean; tireless: boolean; weakened: boolean; speed: number };
}
export const useUi = create<UiState>(() => ({
  screen: 'loading', progress: 0, loadingText: '', hp: 1, stamina: 1, blessed: false, power: -1, heals: 3, focus: false, exhausted: false, prompt: null, objective: '', count: '', done: null, story: null, saved: null, narration: true, markers: true, subtitle: null, place: null, hint: null, lore: null, boss: null, nameCard: null, letterbox: false, toast: null, weapon: 'fists', owned: 'fists', arrows: 0, stance: '', fighting: false, hurt: 0, fps: 0, showFps: false, quality: 'high', shake: 1, volume: 0.8, dark: 1, skip: false, standIn: false, music: 0.8,
  training: false, bench: false, debug: false, lines: false, drills: { kind: 'soldier', count: 1, drill: 'still', endless: true, tireless: false, weakened: false, speed: 1 },
}));
const cur = () => useUi.getState();
/** Skips the store when nothing changed, since the HUD is pushed every frame. */
export function setUi(p: Partial<UiState>) {
  const s = cur();
  for (const k of Object.keys(p) as (keyof UiState)[]) if (s[k] !== p[k]) { useUi.setState(p); return; }
}

// Settings are a convenience of this browser only. Storage may be missing or refuse, and the game must not care.
const KEEP = ['quality', 'volume', 'music', 'shake', 'showFps', 'narration', 'markers'] as const;
try { const d = JSON.parse(localStorage.getItem('koa-settings') ?? '{}'); setUi({ ...(d.quality in QUALITY ? { quality: d.quality } : {}), ...(typeof d.shake === 'number' ? { shake: d.shake } : {}), ...(typeof d.volume === 'number' ? { volume: d.volume } : {}), ...(typeof d.music === 'number' ? { music: d.music } : {}), showFps: d.showFps === true, narration: d.narration !== false, markers: d.markers !== false }); } catch { /* defaults */ }
useUi.subscribe((s, p) => { if (KEEP.some((k) => s[k] !== p[k])) try { localStorage.setItem('koa-settings', JSON.stringify({ quality: s.quality, volume: s.volume, music: s.music, shake: s.shake, showFps: s.showFps, narration: s.narration, markers: s.markers })); } catch { /* fine */ } });

/** The journey so far, kept in this browser. Where storage is refused, the game simply starts from the beginning each time. */
const SAVE = 'koa-journey-2';
export const keep = (save: object | null) => { try { if (save) localStorage.setItem(SAVE, JSON.stringify(save)); else localStorage.removeItem(SAVE); } catch { /* fine */ } };
export const kept = <T>(): T | null => { try { return JSON.parse(localStorage.getItem(SAVE) ?? 'null') as T | null; } catch { return null; } };
