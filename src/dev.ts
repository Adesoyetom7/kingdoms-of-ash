import type { RootState } from '@react-three/fiber';
import { game } from './game';
import { Bot } from './sim/bot';
import { cleanFrame } from './render/effects/cleanFrame';

/** With #dev in the address the page only draws when a playtest script asks, so slow machines can still test a whole run. */
export const DEV = location.hash === '#dev';
export function installDev(state: () => RootState) {
  const draw = () => { const s = state(); s.advance(s.clock.elapsedTime + 1e-4); };
  Object.assign(window, {
    koa: Object.assign(game, {
      draw, gl: state().gl, state, cleanFrame,
      /** Draws one frame and counts the broken numbers (NaN or infinity) in the raw 3D picture. */
      broken() {
        let n = 0; const at: number[][] = [];
        cleanFrame.probe = (gl, raw) => { const px = new Uint16Array(raw.width * raw.height * 4); gl.readRenderTargetPixels(raw, 0, 0, raw.width, raw.height, px); for (let i = 0; i < px.length; i++) if ((px[i] & 0x7c00) === 0x7c00) { n++; if (at.length < 4) at.push([(i >> 2) % raw.width, Math.floor((i >> 2) / raw.width), px[i]]); } };
        draw(); cleanFrame.probe = null; return { n, at };
      },
      tick(dt: number) { const s = state(); game.update(dt, s.camera as never, s.gl.domElement.height); },
      autoplay(skill = 1) { game.bot = new Bot(game.sim, skill); },
      /** Runs the game for some seconds, or until a condition holds, then draws one frame. */
      drawn(seconds: number, until?: () => boolean) {
        const s = state(), n = Math.round(seconds * 30);
        for (let i = 0; i < n && !until?.(); i++) game.update(1 / 30, s.camera as never, s.gl.domElement.height);
        draw();
      },
    }),
  });
}
