import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { memo, useEffect, useRef } from 'react';
import { HalfFloatType, NoToneMapping, type PerspectiveCamera } from 'three';
import { DEV, installDev } from '../dev';
import { game } from '../game';
import { setUi, useUi } from '../state/store';
import { Hud } from './Hud';
import { DeadScreen, EndScreen, LoadingScreen, LorePanel, OpeningText, PauseScreen, TitleScreen } from './Screens';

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
  const q = useUi((s) => s.quality), high = q === 'high';
  return (
    <Canvas shadows frameloop={DEV ? 'never' : 'always'} dpr={high ? [1, 1.75] : [0.75, 1]} camera={{ fov: 52, near: 0.1, far: 900 }} gl={{ antialias: false, toneMapping: NoToneMapping, powerPreference: 'high-performance' }}>
      <Loop />
      <EffectComposer multisampling={high ? 4 : 0} frameBufferType={HalfFloatType}>
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.75} radius={0.72} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.22} darkness={0.62} />

        <BrightnessContrast brightness={0.01} contrast={0.13} />
        <Noise premultiply opacity={0.16} />
      </EffectComposer>
    </Canvas>
  );
});

export function App() {
  const screen = useUi((s) => s.screen), overlay = useRef<HTMLDivElement>(null);
  useEffect(() => { game.overlay = overlay.current; }, []);
  return (
    <main>
      <View />
      <div ref={overlay} className="overlay" aria-hidden="true" />
      <Hud />
      <OpeningText />
      <LorePanel />
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'title' && <TitleScreen />}
      {screen === 'paused' && <PauseScreen />}
      {screen === 'dead' && <DeadScreen />}
      {screen === 'ended' && <EndScreen />}
    </main>
  );
}
