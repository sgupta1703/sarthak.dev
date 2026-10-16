import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Object3D, Vector3 } from 'three';
import { COLORS, ROOM, SCREEN, WINDOW } from '../config';
import { fx } from '../fx';
import { useDesk } from '../store';

/* Moonlight rims the room from the window; a dim sky fill keeps the shadows
   from going pure black. Reflections come from three light shapes (window,
   lamp, monitor) baked once into an environment map, no HDRI download. */
/* A soft key light beside the camera that rises only while an object is in
   focus, the way a photographer would light a close-up. */
function FocusLight() {
  const light = useRef();
  const camera = useThree((s) => s.camera);
  const state = useMemo(() => ({ level: 0, offset: new Vector3() }), []);
  useFrame((_, dt) => {
    const s = useDesk.getState();
    const want = s.phase === 'ready' && s.focus !== 'overview' && !s.transit ? 1 : 0;
    state.level += (want - state.level) * Math.min(1, dt * 2.2);
    state.offset.set(0.22, 0.2, 0.05).applyMatrix4(camera.matrixWorld);
    light.current.position.copy(state.offset);
    light.current.intensity = 0.32 * state.level * fx.light * (s.lightsOut ? 0.3 : 1);
  });
  return <pointLight ref={light} color="#ffeedd" distance={3} decay={2} intensity={0} />;
}

export default function Lighting() {
  const moon = useRef();
  const fill = useRef();
  const target = useMemo(() => new Object3D(), []);
  const scene = useThree((s) => s.scene);
  useEffect(() => { target.position.set(0.1, 0.8, -0.15); }, [target]);

  useFrame(() => {
    const s = useDesk.getState();
    const dark = s.lightsOut ? 0.35 : 1;
    if (moon.current) moon.current.intensity = 0.55 * fx.light * dark;
    if (fill.current) fill.current.intensity = 0.16 * fx.light * dark;
    scene.environmentIntensity = 0.45 * fx.light * (s.lamp ? 1 : 0.6) * dark;
  });

  const wz = (WINDOW.z0 + WINDOW.z1) / 2;
  const wy = (WINDOW.y0 + WINDOW.y1) / 2;
  return (
    <>
      <directionalLight ref={moon} position={[ROOM.left - 2.6, 3.1, wz + 0.4]} color={COLORS.moon} target={target} />
      <primitive object={target} />
      <hemisphereLight ref={fill} args={['#1d2741', '#0b0807']} />
      <FocusLight />
      <Environment resolution={128} frames={1} background={false}>
        <Lightformer form="rect" intensity={1.6} color={COLORS.moon} position={[ROOM.left - 0.1, wy, wz]} rotation={[0, Math.PI / 2, 0]} scale={[WINDOW.z1 - WINDOW.z0, WINDOW.y1 - WINDOW.y0, 1]} />
        <Lightformer form="circle" intensity={5} color={COLORS.lamp} position={[-0.4, 1.12, 0.05]} rotation={[Math.PI / 2, 0, 0]} scale={0.18} />
        <Lightformer form="rect" intensity={1.2} color={COLORS.monitor} position={SCREEN.center} rotation={[0, Math.PI, 0]} scale={[SCREEN.width, SCREEN.height, 1]} />
        <Lightformer form="rect" intensity={0.25} color="#2a3550" position={[0.6, ROOM.ceiling - 0.05, 0.8]} rotation={[Math.PI / 2, 0, 0]} scale={[3, 3, 1]} />
      </Environment>
    </>
  );
}
