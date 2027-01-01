import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { memo, useEffect, useRef } from 'react';
import { HalfFloatType, NoToneMapping, type PerspectiveCamera } from 'three';
import { DEV, installDev } from '../dev';
import { game } from '../game';
import { cleanFrame } from '../render/effects/cleanFrame';
import { PHONE } from '../state/device';
import { setUi, useUi } from '../state/store';
import { LITE, QUALITY } from '../config/quality';
import { Hud } from './Hud';
import { Touch } from './Touch';
import { StoryScreen } from './Story';
import { ReadOut, Workbench } from './Workbench';
import { DeadScreen, Ended, LoadingScreen, LorePanel, PauseScreen, TitleScreen } from './Screens';

function Loop() {
  const { scene, gl, camera } = useThree(), get = useThree((s) => s.get);
  useEffect(() => {
    if (DEV) installDev(get);
    game.load(scene, gl, camera as PerspectiveCamera).catch((e) => { console.error(e); setUi({ loadingText: `The game could not start: ${e instanceof Error ? e.message : e}` }); });
  }, [scene, gl, camera, get]);
  useFrame((s, dt) => { if (!DEV) game.update(dt, s.camera as PerspectiveCamera, s.gl.domElement.height); });
  return null;
}

/** The canvas never re-renders with the HUD. Resolution is fixed per quality setting, not scaled on the fly. */
const View = memo(function View() {
  const q = useUi((s) => s.quality), Q = QUALITY[q], sharp = useUi((s) => s.sharp), dpr = Math.min(Q.dpr[1], Math.max(Q.dpr[0], window.devicePixelRatio)) * LITE.sharp[sharp];
  return (
    <Canvas shadows frameloop={DEV ? 'never' : 'always'} dpr={PHONE ? dpr : Q.dpr} camera={{ fov: 52, near: 0.1, far: 900 }} gl={{ antialias: false, toneMapping: NoToneMapping, powerPreference: 'high-performance' }}>
      <Loop />
      <EffectComposer multisampling={Q.msaa} frameBufferType={HalfFloatType}>
        {/* First, so nothing broken in the 3D picture can reach bloom and spread. */}
        <primitive object={cleanFrame} dispose={null} />
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.38} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.22} darkness={0.5} />

        <HueSaturation saturation={0.1} />
        <BrightnessContrast brightness={0.0} contrast={0.17} />
        <Noise premultiply opacity={0.1} />
      </EffectComposer>
    </Canvas>
  );
});

export function App() {
  const screen = useUi((s) => s.screen), overlay = useRef<HTMLDivElement>(null);
  useEffect(() => { game.overlay = overlay.current; }, []);
  return (
    <main className={PHONE ? 'phone' : undefined}>
      <View />
      <div ref={overlay} className="overlay" aria-hidden="true" />
      {PHONE && <Touch />}
      <Hud />
      <ReadOut />
      <Workbench />
      <LorePanel />
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'title' && <TitleScreen />}
      {screen === 'story' && <StoryScreen />}
      {screen === 'paused' && <PauseScreen />}
      {screen === 'dead' && <DeadScreen />}
      {screen === 'ended' && <Ended />}
      {PHONE && <div className="upright"><b /><h2>Turn your phone sideways</h2></div>}
    </main>
  );
}
