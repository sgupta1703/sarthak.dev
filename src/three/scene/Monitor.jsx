import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, Group, ShaderMaterial } from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { SCREEN, COLORS, DESK, ROOM } from '../config';
import { accentColor } from '../theme';
import { useDesk } from '../store';
import { createScreenMaterial } from '../materials/screen';
import { TerminalSurface } from '../terminal/surface';
import { metal, plastic, glow } from '../materials/library';
import { box, mergeByMaterial, part, rbox, slab, tube } from './geometry';
import { fx } from '../fx';
import { desk } from '../store';

RectAreaLightUniformsLib.init();

const [W, H] = [SCREEN.width, SCREEN.height];
const STAND_DROP = SCREEN.center[1] - DESK.top;

/* Housing, stand and base, in the screen's local space (panel at z = 0). */
function buildMonitor() {
  const g = new Group();
  const shell = plastic({ color: '#121316', roughness: 0.42 });
  const alu = metal({ color: '#5d6168', roughness: 0.36, axis: 'y' });
  const bezel = part(g, slab(W + 0.018, H + 0.03, 0.02, 0.006), shell, [0, -0.005, -0.0101]);
  bezel.castShadow = true;
  part(g, rbox(0.38, 0.24, 0.045, 0.02, 3), shell, [0, 0.0, -0.04]).castShadow = true;
  // Vents on the back and a power LED under the chin.
  for (let i = 0; i < 9; i++) part(g, box(0.18, 0.003, 0.002), plastic({ color: '#0b0c0e', roughness: 0.7 }), [0, 0.09 - i * 0.012, -0.0628]);
  part(g, box(0.004, 0.0015, 0.001), glow('#7fd3ff', 2.5), [0.255, -H / 2 - 0.016, 0.0002]);
  // Neck and foot.
  const neckTop = 0.04;
  const neckBottom = -STAND_DROP + 0.012;
  part(g, rbox(0.065, neckTop - neckBottom, 0.018, 0.006, 2), alu, [0, (neckTop + neckBottom) / 2, -0.074]).castShadow = true;
  part(g, rbox(0.26, 0.012, 0.19, 0.006, 3), alu, [0, -STAND_DROP + 0.006, -0.05]).castShadow = true;
  // Cable from the back, down behind the desk.
  part(g, tube([[0.08, -0.06, -0.065], [0.1, -0.2, -0.13], [0.13, -STAND_DROP + 0.01, -0.2], [0.16, -STAND_DROP - 0.1, -0.22]], 0.0035, 24, 6), plastic({ color: '#0e0f11', roughness: 0.6 }));
  return mergeByMaterial(g);
}

/* Bias lighting: an LED strip on the monitor's back washes the wall behind it
   in the site's accent color. A soft additive halo, no extra light. */
function biasMaterial() {
  return new ShaderMaterial({
    uniforms: { uColor: { value: accentColor() }, uLevel: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uLevel;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(2.0, 2.0);
        float d = length(p * vec2(1.0, 1.25));
        float glow = exp(-d * d * 3.2) * 0.9 + exp(-d * d * 12.0) * 0.4;
        gl_FragColor = vec4(uColor * glow * uLevel, 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}

/* The panel shows snapshot → glitch → terminal. Its brightness drives the
   area light in front of it, so what's on screen lights the desk. */
export default function Monitor({ children }) {
  const surface = useMemo(() => new TerminalSurface(), []);
  const material = useMemo(() => createScreenMaterial(surface.texture), [surface]);
  const body = useMemo(buildMonitor, []);
  const bias = useMemo(biasMaterial, []);
  const light = useRef();
  const tint = useMemo(() => new Color(), []);
  const cool = useMemo(() => new Color(COLORS.monitor), []);
  const white = useMemo(() => new Color('#ffffff'), []);

  useEffect(() => {
    desk.surface = surface;
    return () => {
      if (desk.surface === surface) desk.surface = null;
      surface.dispose();
      material.dispose();
    };
  }, [surface, material]);

  useFrame((state) => {
    const ds = useDesk.getState();
    bias.uniforms.uLevel.value = 0.16 * fx.power * (0.35 + 0.65 * fx.light) * (ds.party ? 1.8 : 1);
    if (ds.party) bias.uniforms.uColor.value.setHSL((state.clock.elapsedTime * 0.3) % 1, 0.9, 0.6);
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uMix.value = fx.screenMix;
    u.uFlicker.value = fx.flicker;
    u.uPower.value = fx.power;
    if (u.uSnapshot.value !== fx.snapshot) u.uSnapshot.value = fx.snapshot;
    const rect = fx.snapshot && fx.snapRect;
    if (rect) u.uSnapRect.value.set(rect[0], rect[1], rect[2], rect[3]);
    else u.uSnapRect.value.set(0, 0, 0, 0);
    if (light.current) {
      // A page snapshot lights the room with its own brightness; the terminal glows cyan.
      const lum = fx.screenLum * (1 - fx.screenMix) + surface.luminance * fx.screenMix;
      tint.copy(white).lerp(cool, fx.screenMix);
      light.current.color.copy(tint);
      light.current.intensity = fx.power * (3.2 + lum * 40) * (1 - fx.flicker * 0.6);
    }
  });

  return (
    <group position={SCREEN.center}>
      <primitive object={body} />
      <mesh material={bias} position={[0, 0.02, ROOM.back - SCREEN.center[2] + 0.004]} renderOrder={2}>
        <planeGeometry args={[1.25, 0.82]} />
      </mesh>
      <mesh material={material} name="screen"
        onClick={(e) => {
          if (e.delta > 6 || useDesk.getState().phase !== 'ready') return;
          e.stopPropagation();
          // Focus the input inside the tap itself, so phones open their keyboard.
          desk.terminal?.focus();
          if (useDesk.getState().focus !== 'monitor') desk.activate ? desk.activate('monitor') : desk.focus('monitor');
        }}
        onPointerOver={() => { document.body.style.cursor = 'text'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}>
        <planeGeometry args={[W, H]} />
      </mesh>
      <rectAreaLight ref={light} width={W} height={H} position={[0, 0, 0.004]} rotation={[0, Math.PI, 0]} />
      {children}
    </group>
  );
}

