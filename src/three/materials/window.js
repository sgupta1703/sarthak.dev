import { AdditiveBlending, Color, ShaderMaterial, Vector3, Vector4 } from 'three';
import { NOISE } from './glsl';

const DEG = Math.PI / 180;

/* Rain on glass, at real scale (uv is metres on the pane): small beads that
   swell and evaporate, and narrow drops running down, each leaving a thin wet
   line and a few tiny beads behind. Returns (refraction offset xy, coverage). */
export const RAIN = /* glsl */ `
vec3 dkStaticDrops(vec2 uv, float t, float cells) {
  vec2 st = uv * cells;
  vec2 id = floor(st);
  vec2 f = fract(st) - 0.5;
  vec3 n = dkHash3(id);
  vec2 c = (n.xy - 0.5) * 0.6;
  float life = fract(t * 0.05 + n.z);
  float size = (0.07 + 0.2 * n.x * n.x) * smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.8, 1.0, life)) * step(0.64, fract(n.z * 7.31));
  vec2 d = f - c;
  float m = smoothstep(size, size * 0.45, length(d));
  return vec3(d * m * 0.9, m);
}

vec3 dkSlidingDrops(vec2 uv, float t) {
  vec2 grid = vec2(26.0, 1.8);              // 3.8 cm columns, 55 cm tall cells
  vec2 st = uv * grid;
  float colId = floor(st.x);
  float speed = 0.5 + dkHash1(colId * 13.7) * 0.8;
  st.y += t * speed;
  vec2 id = floor(st);
  vec2 f = fract(st);
  float n = dkHash1(id.x * 3.71 + id.y * 91.3);
  float alive = step(0.6, n);
  float x = 0.5 + (n - 0.5) * 0.5 + sin(st.y * 11.0 + n * 6.0) * 0.025;
  float headY = 0.18;
  // Distances in metres, so the drop is round whatever the cell's shape.
  vec2 dm = vec2((f.x - x) / grid.x, (f.y - headY) / grid.y);
  float head = smoothstep(0.0024, 0.0011, length(dm * vec2(1.0, 0.75))) * alive;
  float above = dm.y;
  float fade = step(0.0, above) * exp(-above * 7.0) * alive;
  float line = smoothstep(0.0007, 0.0002, abs(dm.x)) * fade * 0.4;
  float k = floor(above * 120.0);
  float bead = smoothstep(0.001, 0.0003, length(vec2(dm.x, (fract(above * 120.0) - 0.5) / 120.0)))
             * step(0.55, dkHash1(k + id.x * 7.3 + id.y * 1.7)) * fade;
  float m = max(head, max(line, bead));
  return vec3(dm * 22.0 * head + vec2(dm.x * 22.0, 0.0) * bead, m);
}

vec3 dkRain(vec2 uv, float t) {
  vec3 a = dkStaticDrops(uv, t, 105.0);
  vec3 c = dkStaticDrops(uv + 3.1, t * 1.3, 170.0) * vec3(0.7, 0.7, 0.6);
  vec3 b = dkSlidingDrops(uv, t);
  return vec3(a.xy + b.xy + c.xy, clamp(a.z + b.z + c.z, 0.0, 1.0));
}

/* Rain falling outside: thin slanted streaks, brightest where they cross the
   city's light. uv is the outside view's coordinates. */
float dkRainStreaks(vec2 uv, float t) {
  vec2 p = uv * vec2(140.0, 9.0);
  p.x += p.y * 0.18;
  float col = floor(p.x);
  float h = dkHash1(col * 1.37);
  p.y += t * (11.0 + h * 6.0) + h * 20.0;
  float seg = fract(p.y);
  float on = step(0.7, dkHash1(col * 7.1 + floor(p.y) * 3.3));
  float x = abs(fract(p.x) - 0.5);
  return on * smoothstep(0.06, 0.0, x) * smoothstep(0.0, 0.15, seg) * smoothstep(0.55, 0.25, seg);
}
`;

/* The city outside: downtown San Diego across the bay at night ("San Diego
   Skyline at Night" by Stephen Crane, Unsplash License), graded for 2am. It's
   an ordinary photo, so each view ray is projected onto the photo's image
   plane (as a camera would), which keeps it straight-edged and in place from
   anywhere in the room. The bay's own reflections sway a little below the
   waterline. */
export const CITY = /* glsl */ `
uniform sampler2D uCity;
uniform vec4 uView;    // yaw, pitch the photo faces (radians); its half-width, half-height (tangent units)
uniform float uWater;  // the waterline, as a texture v
uniform float uCityMix; // 0 until the photo has loaded, then fades to 1

vec2 dkCityUv(vec3 dir) {
  float y0 = uView.x, p0 = uView.y;
  vec3 F = vec3(-cos(p0) * cos(y0), sin(p0), -cos(p0) * sin(y0));
  vec3 R = vec3(sin(y0), 0.0, -cos(y0));
  vec3 U = cross(R, F);
  vec2 tp = vec2(dot(dir, R), dot(dir, U)) / max(dot(dir, F), 0.05);
  return 0.5 + tp / (2.0 * uView.zw);
}

vec3 dkCity(vec3 dir, vec2 bend, float t, float stars) {
  vec2 uv = dkCityUv(dir) + bend;
  float below = uWater - uv.y;
  if (below > 0.0) {
    float k = smoothstep(0.0, 0.08, below);
    uv.x += (sin(uv.y * 900.0 + t * 1.3) * 0.0009 + sin(uv.y * 310.0 - t * 0.8) * 0.0013) * k;
  }
  // Until the photo arrives (it loads after the desk opens), a plain night sky.
  vec3 plain = mix(vec3(0.012, 0.016, 0.04), vec3(0.03, 0.03, 0.05), smoothstep(uWater + 0.25, uWater - 0.05, uv.y));
  vec3 col = mix(plain, texture2D(uCity, uv).rgb, uCityMix);
  // Lights Out: the city dims and more stars come out over the dark sky.
  if (stars > 0.0) {
    vec2 sp = vec2(atan(-dir.z, -dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 63.0;
    vec3 sh = dkHash3(floor(sp));
    float star = smoothstep(0.08, 0.0, length(fract(sp) - 0.5 - (sh.xy - 0.5) * 0.6)) * step(0.8, sh.z);
    float sky = smoothstep(0.08, 0.0, dot(col, vec3(0.33))) * step(uWater + 0.04, uv.y);
    vec3 night = vec3(0.9, 0.95, 1.0) * star * sky * (0.6 + 0.4 * sin(t * 2.0 + sh.x * 30.0));
    col = mix(col, col * 0.3 + night, stars);
  }
  return col;
}
`;

/* The window pane: the photographed skyline by view direction, refracted
   through the drops on the glass, with rain falling beyond it. */
export function createGlassMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uStars: { value: 0 }, uRain: { value: 1 }, uLevel: { value: 1 },
      uCity: { value: null }, uCityMix: { value: 0 }, uGain: { value: 1 }, uWater: { value: 0.357 },
      // Facing 22 deg right of straight out and 6.8 deg up, 100 deg wide (3:2).
      uView: { value: new Vector4(22 * DEG, 6.8 * DEG, Math.tan(50 * DEG), Math.tan(50 * DEG) * 2 / 3) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStars, uRain, uLevel, uGain;
      varying vec3 vWorld;
      varying vec2 vUv;
      ${NOISE}
      ${RAIN}
      ${CITY}
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        vec2 glassUv = vec2(vWorld.z, vWorld.y);
        vec3 drops = vec3(0.0);
        vec3 city = dkCity(dir, vec2(0.0), uTime, uStars) * uGain;
        vec3 col = city * 0.82;
        // Low quality: no drops, so no second, refracted look at the city.
        if (uRain > 0.5) {
          drops = dkRain(glassUv, uTime);
          vec3 base = city * (0.82 - drops.z * 0.1);
          // A bead bends the view by a few degrees, and flips it a little.
          vec3 refracted = dkCity(dir, drops.xy * 0.3, uTime, uStars) * uGain;
          col = mix(base, refracted * 0.95, drops.z * 0.8);
          // Rain falling beyond the glass, lit by the city behind it.
          vec2 ang = vec2(atan(-dir.z, -dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 1.6;
          float streak = dkRainStreaks(ang, uTime);
          col += vec3(0.55, 0.6, 0.7) * streak * (0.03 + dot(city, vec3(0.33)) * 0.6);
        }
        // A cold film on the glass and a faint highlight on each bead.
        col += vec3(0.006, 0.009, 0.014) * (1.0 - drops.z);
        col += vec3(0.3, 0.36, 0.48) * drops.z * smoothstep(0.02, 0.06, length(drops.xy)) * 0.06;
        gl_FragColor = vec4(col * uLevel, 1.0 - uStars * 0.82);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
  });
}

/* Moonlight through the window, cast on the desk, walls and floor: each
   point traces back along the light to the pane, so the window frame, its
   mullions and the rain drops all appear in the patch. Added on top. */
export function createMoonPatchMaterial({ windowX, z0, z1, y0, y1, color = '#8fa9e0', direction = [0.78, -0.5, -0.38] } = {}) {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color(color) },
      uDir: { value: new Vector3(...direction).normalize() },
      uWin: { value: [windowX, z0, z1, y0, y1] },
      uStrength: { value: 0.16 },
      uRain: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStrength, uRain;
      uniform vec3 uColor, uDir;
      uniform float uWin[5];
      varying vec3 vWorld;
      ${NOISE}
      ${RAIN}
      void main() {
        float s = (uWin[0] - vWorld.x) / -uDir.x;
        if (s < 0.0) discard;
        vec3 q = vWorld - uDir * s;
        float soft = 0.006 + s * 0.012;
        float inside = smoothstep(uWin[1] - soft, uWin[1] + soft, q.z) * smoothstep(uWin[2] + soft, uWin[2] - soft, q.z)
                     * smoothstep(uWin[3] - soft, uWin[3] + soft, q.y) * smoothstep(uWin[4] + soft, uWin[4] - soft, q.y);
        float midZ = (uWin[1] + uWin[2]) * 0.5;
        float midY = uWin[3] + (uWin[4] - uWin[3]) * 0.58;
        float bars = smoothstep(0.018, 0.018 + soft, abs(q.z - midZ)) * smoothstep(0.018, 0.018 + soft, abs(q.y - midY));
        vec3 drops = uRain > 0.5 ? dkRain(vec2(q.z, q.y), uTime) : vec3(0.0);
        // Beads throw a dark core with a bright, focused rim.
        float caustic = 1.0 - drops.z * 0.75 + smoothstep(0.3, 0.9, length(drops.xy) * 6.0) * drops.z * 0.9;
        float light = inside * bars * caustic;
        gl_FragColor = vec4(uColor * light * uStrength, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: true,
  });
}
