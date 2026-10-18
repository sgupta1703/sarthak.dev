import { Suspense, lazy, useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { AgXToneMapping, SRGBColorSpace } from 'three';
import { desk, useDesk } from './store';
import Scene from './scene/Scene';
import { MODELS } from './scene/models';
import Morph from './systems/Morph';
import CameraDirector from './systems/CameraDirector';
import FrameStats from './systems/FrameStats';
import TerminalSystem from './systems/TerminalSystem';
import SoundSystem from './systems/SoundSystem';
import Quality from './systems/Quality';
import TerminalInput from './ui/TerminalInput';
import Palette from './ui/Palette';
import Panel from './ui/Panel';
import { Beacons, HotspotNav, HoverLabel, Toasts } from './ui/Overlay';
import { installInteraction } from './systems/interaction';
import { installAchievements } from './systems/achievements';
import { installVoice } from './systems/voice';
import Hud from './ui/Hud';
import Loader from './ui/Loader';
import { installDebug } from './debug';
import './ui/ui.css';

// Dev builds only: ?debug adds frame stats and live knobs. The condition is
// false at build time in production, so the panel's chunk doesn't exist there.
const DebugPanel = import.meta.env.DEV && new URLSearchParams(window.location.search).has('debug')
  ? lazy(() => import('./debug/DebugPanel'))
  : null;
const DPR = [1, 2]; // the starting range; systems/Quality takes over from here

/* The desk: a fixed full-screen canvas over the (hidden) page, plus the DOM
   layers that sit on top of it. Stays mounted after exit with its render loop
   stopped, so a second visit starts instantly. */
export default function Experience({ open, session, bridge }) {
  const root = useRef(null);
  desk.bridge = bridge;

  useEffect(() => {
    desk.root = root.current;
    const portrait = () => useDesk.setState({ portrait: window.innerWidth / window.innerHeight < 0.9 });
    portrait();
    window.addEventListener('resize', portrait);
    const uninstall = installDebug();
    const uninteract = installInteraction();
    const unachieve = installAchievements();
    const unvoice = installVoice();
    return () => {
      window.removeEventListener('resize', portrait);
      uninstall();
      uninteract();
      unachieve();
      unvoice();
      // The loader cache keeps failed downloads too, so a retry would fail
      // without asking the network again. Cleared here rather than inside the
      // canvas: a download that fails at once means the scene never mounts.
      for (const url of MODELS) useGLTF.clear(url);
    };
  }, []);

  // No pinch-zooming the page over the desk (iOS ignores touch-action for this).
  useEffect(() => {
    const el = root.current;
    const stop = (e) => e.preventDefault();
    el.addEventListener('gesturestart', stop);
    return () => el.removeEventListener('gesturestart', stop);
  }, []);

  // iOS asks before sharing device orientation; the first tap on the desk asks.
  useEffect(() => {
    const ask = () => {
      const request = window.DeviceOrientationEvent?.requestPermission;
      if (typeof request === 'function') request.call(window.DeviceOrientationEvent).catch(() => {});
    };
    const el = root.current;
    el.addEventListener('touchend', ask, { once: true });
    return () => el.removeEventListener('touchend', ask);
  }, []);

  // Wheel and touch over the desk must never scroll the hidden page.
  useEffect(() => {
    const el = root.current;
    const stop = (e) => {
      e.stopPropagation();
      // Over the focused monitor, the wheel scrolls the terminal.
      if (useDesk.getState().focus === 'monitor' && e.target.tagName === 'CANVAS') desk.terminal?.shell.scrollBy(e.deltaY < 0 ? 3 : -3);
    };
    el.addEventListener('wheel', stop, { passive: true });
    // On arriving at the monitor (with a real keyboard), the terminal takes focus.
    const arrive = (e) => {
      if (e.detail === 'monitor' && window.matchMedia('(hover: hover)').matches) desk.terminal?.focus();
    };
    window.addEventListener('desk:arrive', arrive);
    return () => {
      el.removeEventListener('wheel', stop);
      window.removeEventListener('desk:arrive', arrive);
    };
  }, []);

  return (
    <div
      ref={root}
      className="desk-root"
      data-desk-skip=""
      style={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Sarthak’s desk, in 3D"
      aria-describedby="desk-help"
    >
      <p id="desk-help" className="sr-only">
        A 3D desk at night. Tab through the objects on the desk and press Enter to open one. The monitor is a terminal:
        type help for commands, or type a question for JARVIS. Escape steps back; Back to site returns to the page.
      </p>
      <Canvas
        className="desk-canvas"
        shadows="percentage"
        dpr={DPR}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false }}
        camera={{ fov: 40, near: 0.01, far: 40, position: [0.9, 1.4, 1.8] }}
        onCreated={({ gl, scene }) => {
          gl.toneMapping = AgXToneMapping;
          gl.toneMappingExposure = 1;
          gl.outputColorSpace = SRGBColorSpace;
          desk.gl = gl;
          // Not drawn until its shaders are linked (systems/Morph.jsx), not even
          // for the first frame, which can come before Morph's effects run.
          scene.visible = false;
        }}
      >
        <color attach="background" args={['#020306']} />
        <Suspense fallback={null}>
          <Scene />
          <SceneReady />
        </Suspense>
        <CameraDirector />
        <TerminalSystem />
        <Morph open={open} session={session} />
        <FrameStats />
        <SoundSystem />
        <Quality />
        <Disposer />
        {DebugPanel && <Suspense fallback={null}><DebugPanel /></Suspense>}
      </Canvas>
      <HoverLabel />
      <Beacons />
      <Panel />
      <Toasts />
      <Hud />
      <HotspotNav />
      <TerminalInput />
      <Palette />
      <Loader />
    </div>
  );
}

// This effect only runs once the suspended scene has committed its objects.
function SceneReady() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.userData.deskReady = true;
    return () => { scene.userData.deskReady = false; };
  }, [scene]);
  return null;
}

/* On unmount, free what three won't free by itself: every geometry, material
   and texture in the scene (many are built in code and shared through caches),
   then the renderer's lists. R3F then drops the WebGL context. */
function Disposer() {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  useEffect(() => () => {
    const textures = new Set();
    scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
        for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) textures.add(u.value);
        m.dispose();
      }
    });
    textures.forEach((t) => t.dispose());
    gl.renderLists.dispose();
  }, [scene, gl]);
  return null;
}
