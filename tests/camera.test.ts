import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Input } from '../src/input/input';
import { FALLEN_HOMELAND as L } from '../src/level/fallenHomeland';
import { CameraRig } from '../src/render/cameraRig';
import { Simulation } from '../src/sim/simulation';
import { emptyInput } from '../src/sim/types';

const finite = (c: PerspectiveCamera) => Number.isFinite(c.position.length() + c.quaternion.length() + c.fov);
const fakeInput = () => ({ yaw: Math.PI, pitch: 0.1, idle: 0, locked: false, aiming: false }) as unknown as Input;

describe('the camera', () => {
  it('never loses its place under rough play and uneven frames', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), sim = await Simulation.create(L, 3), cam = new PerspectiveCamera(52, 1.6, 0.1, 900), rig = new CameraRig(cam), input = fakeInput(); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    sim.progress.playCutscene('general-intro'); sim.cutscene!.t = 4;
    for (let i = 0; i < 6000; i++) {
      const dt = [0, 1 / 144, 1 / 60, 1 / 30, 0.1, 1e-7][Math.floor(r() * 6)], f = { ...emptyInput(), lookYaw: input.yaw, moveX: r() * 2 - 1, moveZ: r() * 2 - 1.3, sprint: r() > 0.5, blockHeld: r() > 0.7, heavyHeld: r() > 0.9 };
      const keys = ['light', 'heavy', 'dodge', 'jump', 'lock', 'heal', 'crouch', 'interact']; if (r() > 0.8) f.pressed = { [keys[Math.floor(r() * keys.length)]]: true };
      input.yaw += (r() - 0.5) * 0.3; input.pitch = Math.max(-0.6, Math.min(0.9, input.pitch + (r() - 0.5) * 0.1)); (input as { idle: number }).idle = r() * 2;
      const alpha = sim.advance(dt, f); rig.update(dt, alpha, sim, input); sim.drain(); if (sim.hero.state.name === 'dead' && sim.canRespawn) sim.respawn(); expect(finite(cam), `frame ${i}`).toBe(true);
    }
    expect(warn).not.toHaveBeenCalled(); warn.mockRestore(); sim.dispose();
  }, 20000);
  it('finds its way back if it is ever given nonsense', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), sim = await Simulation.create(L, 1), cam = new PerspectiveCamera(), rig = new CameraRig(cam), input = fakeInput(); rig.snap(sim);
    for (let i = 0; i < 30; i++) rig.update(1 / 60, 1, sim, input); input.yaw = NaN; for (let i = 0; i < 120; i++) { rig.update(1 / 60, 1, sim, input); expect(finite(cam)).toBe(true); }
    expect(cam.position.distanceTo({ x: sim.hero.pos.x, y: sim.hero.pos.y, z: sim.hero.pos.z } as never)).toBeLessThan(5); expect(warn).toHaveBeenCalled(); warn.mockRestore(); sim.dispose();
  }, 20000);
});
