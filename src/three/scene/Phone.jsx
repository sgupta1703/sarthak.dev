import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, Group, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { DESK, SPOTS } from '../config';
import { mergeByMaterial, part, slab, cyl } from './geometry';
import { metal, solid } from '../materials/library';
import { desk, useDesk } from '../store';
import { fx } from '../fx';
import { drawLockScreen } from './screens/phone';
import { DEMO_LENGTH, drawPhoneDemo, drawPing } from './screens/phoneDemo';

const PW = 0.0715;
const PH = 0.151;
const PT = 0.0078;
const DEMO_FRAME_MS = 1000 / 30;

export default function Phone() {
  const light = useRef();
  const low = useDesk((s) => s.quality === 'low');
  const { body, screen } = useMemo(() => {
    const g = new Group();
    part(g, slab(PW, PH, PT, 0.011, 0.0012), metal({ color: '#3b3f45', roughness: 0.3, axis: 'y' }), [0, 0, 0]).castShadow = true;
    part(g, slab(PW - 0.004, PH - 0.004, 0.0006, 0.0095), solid('#08090b', 0.2, 0.1), [0, 0, PT / 2 + 0.0002]);
    part(g, cyl(0.0062, 0.0062, 0.0016, 18), solid('#111214', 0.25, 0.3), [-0.019, 0.055, -PT / 2 - 0.0007], [Math.PI / 2, 0, 0]);
    const body = mergeByMaterial(g);
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 1012;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    const material = new MeshStandardMaterial({ color: new Color('#000000'), roughness: 0.58, metalness: 0.0, emissive: new Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0 });
    return { body, screen: { canvas, tex, material } };
  }, []);

  const playback = useMemo(() => ({ start: 0, paintedFrame: -1, playing: false, resolve: null }), []);

  useEffect(() => {
    const ctx = screen.canvas.getContext('2d');
    const { width: w, height: h } = screen.canvas;
    const paint = () => { if (!playback.playing) { drawLockScreen(ctx, w, h); screen.tex.needsUpdate = true; } };
    paint();
    document.fonts?.ready.then(paint);
    const id = setInterval(paint, 15000);
    desk.phoneDemo = {
      play() {
        playback.resolve?.(false);
        playback.start = performance.now();
        playback.paintedFrame = -1;
        playback.playing = true;
        desk.sfx?.notify();
        return new Promise((resolve) => { playback.resolve = resolve; });
      },
      stop() {
        playback.playing = false;
        playback.resolve?.(false);
        playback.resolve = null;
        drawLockScreen(ctx, w, h);
        screen.tex.needsUpdate = true;
      },
    };
    // Now and then a notification lights the phone for a moment.
    const ping = setInterval(() => {
      const s = useDesk.getState();
      if (s.phase !== 'ready' || s.phoneAwake || s.focus !== 'overview' || document.hidden) return;
      drawPing(ctx, w, h);
      screen.tex.needsUpdate = true;
      useDesk.setState({ phonePing: true });
      desk.sfx?.notify(0.35);
      setTimeout(() => { useDesk.setState({ phonePing: false }); setTimeout(paint, 600); }, 3200);
    }, 52000);
    return () => { clearInterval(id); clearInterval(ping); screen.tex.dispose(); screen.material.dispose(); };
  }, [screen, playback]);

  useFrame((state, dt) => {
    if (playback.playing) {
      const elapsed = performance.now() - playback.start;
      const t = elapsed / 1000;
      const frame = Math.floor(elapsed / DEMO_FRAME_MS);
      // Redraw/upload at 30fps independently of the camera's frame rate;
      // time-based playback and the final frame keep the original duration.
      if (frame !== playback.paintedFrame || t >= DEMO_LENGTH) {
        drawPhoneDemo(screen.canvas.getContext('2d'), screen.canvas.width, screen.canvas.height, Math.min(t, DEMO_LENGTH));
        screen.tex.needsUpdate = true;
        playback.paintedFrame = frame;
      }
      if (t >= DEMO_LENGTH) {
        playback.playing = false;
        playback.resolve?.(true);
        playback.resolve = null;
      }
    }
    // Asleep the glass stays dark; awake (or a notification) it glows.
    const s = useDesk.getState();
    const target = s.phoneAwake ? 1 : s.phonePing ? 0.75 : 0;
    const m = screen.material;
    m.emissiveIntensity += (target - m.emissiveIntensity) * Math.min(1, dt * 6);
    if (light.current) light.current.intensity = m.emissiveIntensity * 0.12 * (0.6 + 0.4 * fx.light);
  });

  return (
    <group position={[SPOTS.phone[0], DESK.top + PT / 2, SPOTS.phone[2]]} rotation={[-Math.PI / 2, 0, 0.3]}>
      <primitive object={body} />
      <mesh material={screen.material} position={[0, 0, PT / 2 + 0.0006]}>
        <planeGeometry args={[PW - 0.0055, PH - 0.0055]} />
      </mesh>
      {!low && <pointLight ref={light} position={[0, 0, 0.03]} color="#a9c4ff" distance={0.35} decay={2} intensity={0} />}
    </group>
  );
}
