import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, Group, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { DESK, SPOTS } from '../config';
import { mergeByMaterial, part, slab, cyl } from './geometry';
import { metal, solid } from '../materials/library';
import { desk, useDesk } from '../store';
import { fx } from '../fx';
import { drawLockScreen } from './screens/phone';

const PW = 0.0715;
const PH = 0.151;
const PT = 0.0078;

export default function Phone() {
  const light = useRef();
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
    const material = new MeshStandardMaterial({ color: new Color('#000000'), roughness: 0.06, metalness: 0.0, emissive: new Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0 });
    return { body, screen: { canvas, tex, material } };
  }, []);

  useEffect(() => {
    const ctx = screen.canvas.getContext('2d');
    const paint = () => { drawLockScreen(ctx, screen.canvas.width, screen.canvas.height); screen.tex.needsUpdate = true; };
    paint();
    document.fonts?.ready.then(paint);
    const id = setInterval(() => { if (!desk.phoneScreen?.busy) paint(); }, 15000);
    desk.phoneScreen = { ...screen, ctx, paint, busy: false };
    return () => { clearInterval(id); screen.tex.dispose(); screen.material.dispose(); };
  }, [screen]);

  useFrame((state, dt) => {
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
      <pointLight ref={light} position={[0, 0, 0.03]} color="#a9c4ff" distance={0.35} decay={2} intensity={0} />
    </group>
  );
}
