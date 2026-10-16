import { ShaderMaterial, Vector4 } from 'three';

/* The monitor's panel. It shows the page snapshot (letterboxed, unlit, so it
   matches the DOM pixel for pixel during the crossfade), flickers, then
   switches to the terminal. The terminal is pushed above 1.0 so bloom picks
   up its text. Not tone-mapped: the composer's tone mapping covers it later. */
export function createScreenMaterial(terminal) {
  return new ShaderMaterial({
    uniforms: {
      uSnapshot: { value: null },
      uTerminal: { value: terminal },
      uSnapRect: { value: new Vector4(0, 0, 1, 1) },
      uMix: { value: 1 },
      uFlicker: { value: 0 },
      uPower: { value: 1 },
      uBoost: { value: 1.35 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSnapshot;
      uniform sampler2D uTerminal;
      uniform vec4 uSnapRect;
      uniform float uMix, uFlicker, uPower, uBoost, uTime;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      void main() {
        vec2 uv = vUv;
        // Glitch: torn horizontal bands while the panel flickers.
        float band = floor(uv.y * 38.0 + floor(uTime * 24.0) * 7.0);
        float tear = step(1.0 - uFlicker * 0.55, hash(vec2(band, floor(uTime * 30.0))));
        uv.x += tear * (hash(vec2(band, 3.1)) - 0.5) * 0.06 * uFlicker;

        vec2 suv = (uv - uSnapRect.xy) / uSnapRect.zw;
        float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
        vec3 snap = uSnapRect.z > 0.0 ? texture2D(uSnapshot, clamp(suv, 0.0, 1.0)).rgb * inside : vec3(0.0);
        vec3 term = texture2D(uTerminal, uv).rgb * uBoost;
        vec3 color = mix(snap, term, uMix);

        float flick = 1.0 - uFlicker * (0.55 + 0.45 * sin(uTime * 90.0)) * step(0.35, hash(vec2(floor(uTime * 18.0), 1.7)));
        color *= flick * uPower;
        color += vec3(0.02, 0.05, 0.07) * uFlicker * tear;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false,
  });
}
