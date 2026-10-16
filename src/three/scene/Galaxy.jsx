import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial } from 'three';
import { galaxyShape } from '../../site/morph/shapes';
import { ROOM, WINDOW } from '../config';
import { accentColor } from '../theme';
import { useDesk } from '../store';

/* Lights Out: the site's own particle galaxy (the one the 2D page's cloud
   turns into) hangs outside the window, slowly turning. */
export default function Galaxy() {
  const ref = useRef();
  const { geometry, material } = useMemo(() => {
    const shape = galaxyShape({ count: 2600 });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(shape.positions, 3));
    const tint = accentColor();
    const colors = new Float32Array(shape.colors.length);
    for (let i = 0; i < colors.length; i += 3) {
      const c = new Color(shape.colors[i], shape.colors[i + 1], shape.colors[i + 2]).lerp(tint, 0.45);
      colors.set([c.r, c.g, c.b], i);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    const material = new ShaderMaterial({
      uniforms: { uLevel: { value: 0 }, uPixel: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 color;
        uniform float uPixel;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPixel * 2.4 / -mv.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying vec3 vColor;
        void main() {
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * uLevel;
          gl_FragColor = vec4(vColor * a * 1.8, 1.0);
        }
      `,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    return { geometry, material };
  }, []);

  useFrame((state, dt) => {
    const out = useDesk.getState().lightsOut ? 1 : 0;
    const u = material.uniforms;
    u.uLevel.value += (out - u.uLevel.value) * Math.min(1, dt * 0.8);
    u.uPixel.value = state.size.height * state.viewport.dpr * 0.0035;
    ref.current.visible = u.uLevel.value > 0.01;
    ref.current.rotation.y += dt * 0.03;
  });

  return (
    <group position={[ROOM.left - 3.2, (WINDOW.y0 + WINDOW.y1) / 2 + 0.25, (WINDOW.z0 + WINDOW.z1) / 2]} rotation={[0.3, 0, 1.15]} scale={0.2}>
      <points ref={ref} geometry={geometry} material={material} renderOrder={-1} />
    </group>
  );
}
