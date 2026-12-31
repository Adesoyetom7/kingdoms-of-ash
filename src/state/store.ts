import { create } from 'zustand';

export type Screen = 'loading' | 'title' | 'playing' | 'paused' | 'dead' | 'ended';
export interface Subtitle { who?: string; text: string; id: number }
export interface LockInfo { x: number; y: number; visible: boolean }

/** Only what the interface draws. The game never reads its own state from here. */
export interface UiState {
  screen: Screen; progress: number; loadingText: string;
  hp: number; stamina: number; heals: number; focus: boolean; exhausted: boolean;
  prompt: { text: string; blocked: boolean } | null;
  objective: string; subtitle: Subtitle | null;
  place: { title: string; subtitle: string } | null;
  hint: { title: string; body: string } | null;
  lore: { title: string; body: string[] } | null;
  boss: { name: string; hp: number; posture: number; phase: number; phases: number } | null;
  nameCard: { name: string; line: string } | null;
  letterbox: boolean; toast: string | null; hurt: number; fps: number; showFps: boolean;
  quality: 'high' | 'low'; volume: number; opening: number;
}
export const useUi = create<UiState>(() => ({
  screen: 'loading', progress: 0, loadingText: '', hp: 1, stamina: 1, heals: 3, focus: false, exhausted: false, prompt: null, objective: '', subtitle: null, place: null, hint: null, lore: null, boss: null, nameCard: null, letterbox: false, toast: null, hurt: 0, fps: 0, showFps: false, quality: 'high', volume: 0.8, opening: -1,
}));
const cur = () => useUi.getState();
/** Skips the store when nothing changed, since the HUD is pushed every frame. */
export function setUi(p: Partial<UiState>) {
  const s = cur();
  for (const k of Object.keys(p) as (keyof UiState)[]) if (s[k] !== p[k]) { useUi.setState(p); return; }
}

// Settings are a convenience of this browser only. Storage may be missing or refuse, and the game must not care.
const KEEP = ['quality', 'volume', 'showFps'] as const;
try { const d = JSON.parse(localStorage.getItem('koa-settings') ?? '{}'); setUi({ ...(d.quality === 'low' ? { quality: 'low' } : {}), ...(typeof d.volume === 'number' ? { volume: d.volume } : {}), showFps: d.showFps === true }); } catch { /* defaults */ }
useUi.subscribe((s, p) => { if (KEEP.some((k) => s[k] !== p[k])) try { localStorage.setItem('koa-settings', JSON.stringify({ quality: s.quality, volume: s.volume, showFps: s.showFps })); } catch { /* fine */ } });
