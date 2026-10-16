import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, Group, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three';
import { DESK, SPOTS } from '../config';
import { box, cyl, mergeByMaterial, part, rbox, tube } from './geometry';
import { metal, plastic, rubber, solid } from '../materials/library';
import { drawPcb } from './screens/pcb';

const LED_COLORS = ['#5dff8f', '#ff5040', '#5dff8f', '#5fa8ff'];

function pcbMaterial(seed, labels) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const paint = () => drawPcb(canvas, { seed, labels });
  paint();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  document.fonts?.ready.then(() => { paint(); tex.needsUpdate = true; });
  return new MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05 });
}

/* A generic software-defined radio board (the EdgeAI Lab's hardware-in-the-
   loop work) with two antennas, a ribbon cable to a small compute module, and
   status LEDs that blink like a link under test. */
export default function DevBoard() {
  const tint = useMemo(() => new Color(), []);
  const { body, leds } = useMemo(() => {
    const g = new Group();
    const chip = solid('#0d0e10', 0.45, 0.1);
    const shield = metal({ color: '#b8bbbf', roughness: 0.28, axis: 'x', streak: 1600 });
    const gold = metal({ color: '#d9b25f', roughness: 0.25 });
    // The radio board.
    const sdr = pcbMaterial(11, [{ text: 'RF-HIL r2', x: 0.06, y: 0.16 }, { text: 'TX0', x: 0.82, y: 0.22, size: 16 }, { text: 'RX0', x: 0.82, y: 0.86, size: 16 }, { text: 'PWR TX RX LCK', x: 0.06, y: 0.93, size: 14 }]);
    part(g, box(0.135, 0.0016, 0.095), sdr, [0, 0.0058, 0]);
    for (const [x, z] of [[-0.062, -0.042], [0.062, -0.042], [-0.062, 0.042], [0.062, 0.042]]) part(g, cyl(0.0025, 0.0025, 0.005, 8), gold, [x, 0.0025, z]);
    part(g, rbox(0.05, 0.007, 0.038, 0.001, 1), shield, [-0.012, 0.0101, -0.012]);
    part(g, rbox(0.03, 0.006, 0.03, 0.001, 1), shield, [0.035, 0.0096, 0.018]);
    part(g, box(0.016, 0.0022, 0.016), chip, [-0.042, 0.0077, 0.026]);
    part(g, box(0.011, 0.0018, 0.008), chip, [0.004, 0.0075, 0.032]);
    // SMA jacks and rubber-duck antennas.
    for (const z of [-0.03, 0.03]) {
      part(g, cyl(0.0035, 0.0035, 0.012, 12), gold, [0.07, 0.009, z], [0, 0, Math.PI / 2]);
      part(g, cyl(0.0042, 0.0042, 0.008, 6), gold, [0.078, 0.009, z], [0, 0, Math.PI / 2]);
      const ant = part(g, cyl(0.0042, 0.0055, 0.11, 14), rubber({ color: '#151619', roughness: 0.6 }), [0.083 + 0.026, 0.009 + 0.048, z], [0, 0, -0.5]);
      part(g, cyl(0.0058, 0.0058, 0.012, 14), rubber({ color: '#151619', roughness: 0.6 }), [0.085, 0.012, z], [0, 0, -0.5]);
      ant.castShadow = true;
    }
    // USB-C and a header the ribbon plugs into.
    part(g, rbox(0.009, 0.0032, 0.007, 0.0012, 1), shield, [-0.066, 0.0085, -0.01]);
    part(g, box(0.034, 0.008, 0.008), plastic({ color: '#111', roughness: 0.6 }), [-0.02, 0.0105, 0.04]);
    // The compute module.
    const pi = pcbMaterial(23, [{ text: 'CM-4', x: 0.08, y: 0.2 }, { text: 'GPIO', x: 0.65, y: 0.9, size: 16 }]);
    part(g, box(0.085, 0.0016, 0.056), pi, [-0.012, 0.0028, 0.12], [0, 0.3, 0]);
    part(g, rbox(0.03, 0.012, 0.03, 0.002, 2), metal({ color: '#2b2e33', roughness: 0.5 }), [-0.015, 0.009, 0.118], [0, 0.3, 0]);
    for (let i = 0; i < 6; i++) part(g, box(0.028, 0.006, 0.0015), metal({ color: '#2b2e33', roughness: 0.5 }), [-0.015, 0.0175, 0.106 + i * 0.005], [0, 0.3, 0]);
    // Ribbon cable: a flat grey band with a red edge, drooping between the two.
    const ribbon = [[-0.02, 0.0145, 0.044], [-0.025, 0.03, 0.065], [-0.03, 0.012, 0.09], [-0.03, 0.0065, 0.1]];
    for (let i = 0; i < 10; i++) {
      const off = (i - 4.5) * 0.0012;
      part(g, tube(ribbon.map(([x, y, z]) => new Vector3(x + off, y, z)), 0.0006, 20, 4), i === 0 ? solid('#9e2b25', 0.6) : solid('#9ea3a8', 0.6));
    }
    // USB cable off the back of the desk.
    part(g, tube([[-0.07, 0.0085, -0.01], [-0.1, 0.004, -0.02], [-0.14, 0.003, -0.12], [-0.16, 0.003, -0.3]], 0.0022, 24, 6), plastic({ color: '#1a1b1e', roughness: 0.55 }));
    const body = mergeByMaterial(g);
    body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // Four status LEDs in one draw call; instance colors above 1 feed the bloom.
    const leds = new InstancedMesh(new BoxGeometry(0.0028, 0.0016, 0.0018), new MeshBasicMaterial({ toneMapped: false }), 4);
    const o = new Object3D();
    for (let i = 0; i < 4; i++) {
      o.position.set(-0.058 + i * 0.008, 0.0072, 0.04);
      o.updateMatrix();
      leds.setMatrixAt(i, o.matrix);
      leds.setColorAt(i, new Color(0, 0, 0));
    }
    return { body, leds };
  }, []);

  useEffect(() => () => { leds.geometry.dispose(); leds.material.dispose(); }, [leds]);

  // PWR steady; TX/RX flicker in bursts; LOCK breathes.
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const burst = Math.sin(t * 1.3) > -0.2;
    const levels = [
      3,
      burst && Math.sin(t * 37) > 0.2 ? 5 : 0.15,
      burst && Math.sin(t * 29 + 1.3) > 0.1 ? 5 : 0.15,
      1.5 + Math.sin(t * 2.2) * 1.4,
    ];
    LED_COLORS.forEach((c, i) => leds.setColorAt(i, tint.set(c).multiplyScalar(levels[i])));
    leds.instanceColor.needsUpdate = true;
  });

  return (
    <group position={[SPOTS.devboard[0], DESK.top, SPOTS.devboard[2]]} rotation={[0, 0.35, 0]}>
      <primitive object={body} />
      <primitive object={leds} />
    </group>
  );
}

