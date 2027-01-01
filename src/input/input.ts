import { AIM_VIEW, CAMERA } from '../config/tuning';
import { PHONE } from '../state/device';
import { emptyInput, type ActionName, type InputFrame } from '../sim/types';

const KEYS: Record<string, ActionName> = { KeyR: 'heavy', Space: 'dodge', KeyQ: 'lock', Tab: 'lock', KeyE: 'interact', KeyF: 'heal', KeyJ: 'light', KeyK: 'heavy', KeyL: 'block', KeyV: 'jump', KeyG: 'ability', KeyC: 'crouch', KeyX: 'throw', Digit1: 'arm1', Digit2: 'arm2', Digit3: 'arm3', Digit4: 'arm4' };
const PAD: [number, ActionName][] = [[5, 'light'], [7, 'heavy'], [4, 'block'], [1, 'dodge'], [11, 'lock'], [0, 'interact'], [2, 'heal'], [3, 'jump'], [12, 'ability'], [13, 'crouch'], [14, 'arm2'], [15, 'arm3']];

/** What the thumbs are doing. The buttons themselves are drawn by src/ui/Touch.tsx. */
export const noTouch = () => ({ x: 0, y: 0, run: false, block: false, heavy: false });
/** Turns devices into InputFrames. Rebinding would be added here and nowhere else. */
export class Input {
  yaw = Math.PI; pitch = 0.12;
  enabled = false;
  usingPad = false;
  onPause?: () => void;
  /** Tools: the read-out (F3 or `) and the practice panel (T). */
  onTool?: (t: 'debug' | 'bench') => void;
  /** While a panel is open the pointer is free: clicks do not strike, and dragging the view turns it. */
  free = false;
  /** True while a hard lock is held: only then does a flick of the mouse ask for the next foe. Otherwise looking is just looking. */
  locked = false;
  /** While the bow is drawn the view turns more slowly, for a steady hand. */
  aiming = false;
  /** Seconds since the player last turned the view. Camera help waits for this. */
  idle = 9;
  readonly touch = noTouch();
  private held = new Set<string>();
  private pressed: InputFrame['pressed'] = {};
  private padPrev: boolean[] = [];
  private flick = 0;
  private off: (() => void)[] = [];
  private lockedOnce = false;

  constructor(private el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { window.addEventListener(t, f, o); this.off.push(() => window.removeEventListener(t, f, o)); };
    on('keydown', (e) => {
      if (!this.enabled) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause?.(); return; }
      if (e.code === 'F3' || e.code === 'Backquote') { e.preventDefault(); this.onTool?.('debug'); return; }
      if (e.code === 'KeyT') { this.onTool?.('bench'); return; }
      this.usingPad = false; this.held.add(e.code);
      const a = KEYS[e.code]; if (a) this.pressed[a] = true;
    });
    on('keyup', (e) => { this.held.delete(e.code); });
    on('blur', () => this.held.clear());
    on('mousedown', (e) => {
      if (!this.enabled || PHONE) return;
      if (this.free) return;
      this.usingPad = false; this.capture();
      if (e.button === 0) this.pressed.light = true;
      if (e.button === 1) { e.preventDefault(); this.pressed.lock = true; }
      if (e.button === 2) { this.pressed.block = true; this.held.add('Mouse2'); }
    });
    on('mouseup', (e) => { if (e.button === 2) this.held.delete('Mouse2'); });
    on('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    on('wheel', (e) => { if (this.enabled && Math.abs(e.deltaY) > 8) this.pressed[e.deltaY > 0 ? 'lockNext' : 'lockPrev'] = true; }, { passive: true });
    on('mousemove', (e) => { if (this.enabled && !PHONE && (!this.free || (e.buttons && e.target === this.el))) this.look(e.movementX * CAMERA.sensitivity, e.movementY * CAMERA.sensitivity); });
    const change = () => {
      if (document.pointerLockElement) this.lockedOnce = true;
      else if (this.lockedOnce && this.enabled) this.onPause?.(); // Esc releases the mouse: treat it as pause
    };
    document.addEventListener('pointerlockchange', change); this.off.push(() => document.removeEventListener('pointerlockchange', change));
  }

  /** Must run inside a click. Where the browser refuses, moving the mouse still turns the camera. */
  capture() {
    if (PHONE || document.pointerLockElement) return;
    try { (this.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* sandboxed frame */ }
  }
  /** A button on the screen. */
  press(a: ActionName) { if (this.enabled) this.pressed[a] = true; }
  release() { this.lockedOnce = false; Object.assign(this.touch, noTouch()); this.held.clear(); this.pressed = {}; if (document.pointerLockElement) document.exitPointerLock(); }

  look(dx: number, dy: number) {
    if (this.aiming) { dx *= AIM_VIEW.sensitivity; dy *= AIM_VIEW.sensitivity; }
    dx = Math.max(-0.35, Math.min(0.35, dx)); dy = Math.max(-0.35, Math.min(0.35, dy));
    this.yaw -= dx; this.pitch = Math.max(CAMERA.minPitch, Math.min(CAMERA.maxPitch, this.pitch + dy));
    if (Math.abs(dx) + Math.abs(dy) > 0.0015) this.idle = 0;
    // A hard sideways flick while locked on asks for the next target.
    this.flick = this.flick * 0.8 + dx;
    if (!this.locked) this.flick = 0;
    if (Math.abs(this.flick) > 0.5) { this.pressed[this.flick > 0 ? 'lockNext' : 'lockPrev'] = true; this.flick = 0; }
  }

  read(dt: number): InputFrame {
    const f = emptyInput(), h = this.held; this.idle += dt;
    if (!this.enabled) { f.lookYaw = this.yaw; return f; }
    let mx = (h.has('KeyD') ? 1 : 0) - (h.has('KeyA') ? 1 : 0), my = (h.has('KeyW') ? 1 : 0) - (h.has('KeyS') ? 1 : 0);
    const n = Math.hypot(mx, my); if (n > 1) { mx /= n; my /= n; }
    const k = 2.2 * dt; this.look(((h.has('ArrowRight') ? 1 : 0) - (h.has('ArrowLeft') ? 1 : 0)) * k * 0.9, ((h.has('ArrowDown') ? 1 : 0) - (h.has('ArrowUp') ? 1 : 0)) * k * 0.6);
    f.sprint = h.has('ShiftLeft') || h.has('ShiftRight'); f.blockHeld = h.has('Mouse2') || h.has('KeyL'); f.heavyHeld = h.has('KeyR') || h.has('KeyK');

    const t = this.touch; if (t.x || t.y) { mx = t.x; my = t.y; } f.sprint ||= t.run; f.blockHeld ||= t.block; f.heavyHeld ||= t.heavy;

    const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard');
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      const [lx, ly, rx, ry] = pad.axes.map(dz);
      if (lx || ly || rx || ry || pad.buttons.some((b) => b.pressed)) this.usingPad = true;
      if (lx || ly) { mx = lx; my = -ly; }
      if (rx || ry) this.look(rx * Math.abs(rx) * CAMERA.padSensitivity * dt, ry * Math.abs(ry) * CAMERA.padSensitivity * 0.7 * dt);
      for (const [b, a] of PAD) { const d = pad.buttons[b]?.pressed; if (d && !this.padPrev[b]) this.pressed[a] = true; }
      if (pad.buttons[9]?.pressed && !this.padPrev[9]) this.onPause?.();
      f.blockHeld ||= !!pad.buttons[4]?.pressed; f.heavyHeld ||= !!pad.buttons[7]?.pressed; f.sprint ||= !!pad.buttons[10]?.pressed || !!pad.buttons[6]?.pressed;
      this.padPrev = pad.buttons.map((b) => b.pressed);
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    f.moveX = s * my - c * mx; f.moveZ = c * my + s * mx; f.lookYaw = this.yaw;
    f.pressed = this.pressed; this.pressed = {};
    return f;
  }
  dispose() { this.off.forEach((f) => f()); }
}
