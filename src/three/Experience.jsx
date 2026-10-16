import { Suspense, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { AgXToneMapping, SRGBColorSpace } from 'three';
import { desk, useDesk } from './store';
import Scene from './scene/Scene';
import Morph from './systems/Morph';
import CameraDirector from './systems/CameraDirector';
import FrameStats from './systems/FrameStats';
import TerminalSystem from './systems/TerminalSystem';
import SoundSystem from './systems/SoundSystem';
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
    };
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
    <div ref={root} className="desk-root" data-desk-skip="" style={{ opacity: 0 }}>
      <Canvas
        className="desk-canvas"
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false }}
        camera={{ fov: 40, near: 0.01, far: 40, position: [0.9, 1.4, 1.8] }}
        onCreated={({ gl }) => {
          gl.toneMapping = AgXToneMapping;
          gl.toneMappingExposure = 1;
          gl.outputColorSpace = SRGBColorSpace;
          desk.gl = gl;
        }}
      >
        <color attach="background" args={['#020306']} />
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
        <CameraDirector />
        <TerminalSystem />
        <Morph open={open} session={session} />
        <FrameStats />
        <SoundSystem />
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
