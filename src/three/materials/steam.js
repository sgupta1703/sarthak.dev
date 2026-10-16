import { DoubleSide, ShaderMaterial } from 'three';
import { NOISE } from './glsl';

/* Coffee steam: a ribbon of scrolling noise that thins and twists as it
   rises, lit faintly by whatever's around it (the lamp, mostly). */
export function createSteamMaterial() {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLevel: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float k = uv.y * uv.y;
        p.x += sin(uv.y * 5.0 + uTime * 0.9) * 0.012 * k;
        p.z += cos(uv.y * 4.0 + uTime * 0.7) * 0.01 * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel;
      varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float n = dkFbm(vec3(uv.x * 3.2, uv.y * 2.2 - uTime * 0.32, uTime * 0.05));
        float wisp = smoothstep(0.46, 0.9, n) * (0.6 + 0.4 * dkNoise(vec3(uv * 8.0, uTime * 0.3)));
        float edges = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x);
        float fade = smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.45, uv.y);
        float a = wisp * edges * fade * 0.13 * uLevel;
        gl_FragColor = vec4(vec3(0.92, 0.88, 0.84), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}
