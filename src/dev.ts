import type { RootState } from '@react-three/fiber';
import { game } from './game';
import { Bot } from './sim/bot';

/** With #dev in the address the page only draws when a playtest script asks, so slow machines can still test a whole run. */
export const DEV = location.hash === '#dev';
export function installDev(state: () => RootState) {
  const draw = () => { const s = state(); s.advance(s.clock.elapsedTime + 1e-4); };
  Object.assign(window, {
    koa: Object.assign(game, {
      draw, gl: state().gl,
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
