import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color } from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { SCREEN, COLORS } from '../config';
import { createScreenMaterial } from '../materials/screen';
import { TerminalSurface } from '../terminal/surface';
import { fx } from '../fx';
import { desk } from '../store';

RectAreaLightUniformsLib.init();

const [W, H] = [SCREEN.width, SCREEN.height];

/* The monitor's panel: snapshot → glitch → terminal. Its brightness drives
   the area light in front of it, so what's on screen lights the desk. */
export default function Monitor({ children }) {
  const surface = useMemo(() => new TerminalSurface(), []);
  const material = useMemo(() => createScreenMaterial(surface.texture), [surface]);
  const light = useRef();
  const tint = useMemo(() => new Color(), []);
  const cool = useMemo(() => new Color(COLORS.monitor), []);
  const white = useMemo(() => new Color('#ffffff'), []);

  useEffect(() => {
    desk.surface = surface;
    if (!desk.terminal) {
      surface.draw({
        lines: [[{ t: 'SG-BIOS v2.0', c: 'dim' }], [{ t: 'desk ready.', c: 'green' }]],
        prompt: [{ t: 'sarthak@desk', c: 'green' }, { t: ':', c: 'dim' }, { t: '~', c: 'accent' }, { t: '$ ', c: 'dim' }],
        input: '',
        cursorOn: true,
      });
    }
    return () => {
      if (desk.surface === surface) desk.surface = null;
      surface.dispose();
      material.dispose();
    };
  }, [surface, material]);

  useFrame((state) => {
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
      light.current.intensity = fx.power * (2 + lum * 46) * (1 - fx.flicker * 0.6);
    }
  });

  return (
    <group position={SCREEN.center}>
      <mesh material={material} name="screen">
        <planeGeometry args={[W, H]} />
      </mesh>
      <rectAreaLight ref={light} width={W} height={H} position={[0, 0, 0.004]} rotation={[0, Math.PI, 0]} />
      {children}
    </group>
  );
}
