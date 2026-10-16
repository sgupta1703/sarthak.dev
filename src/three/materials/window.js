import { AdditiveBlending, Color, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from './glsl';

/* Rain on glass: static beads that swell and evaporate, plus drops that
   slide down leaving a trail. Returns (refraction offset xy, coverage). */
export const RAIN = /* glsl */ `
vec3 dkStaticDrops(vec2 uv, float t) {
  vec2 st = uv * 46.0;
  vec2 id = floor(st);
  vec2 f = fract(st) - 0.5;
  vec3 n = dkHash3(id);
  vec2 c = (n.xy - 0.5) * 0.7;
  float life = fract(t * 0.035 + n.z);
  float size = (0.08 + 0.2 * n.x) * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.75, 1.0, life)) * step(0.62, fract(n.z * 7.31));
  vec2 d = f - c;
  float m = smoothstep(size, size * 0.55, length(d));
  return vec3(d * m * 1.6, m);
}

vec3 dkSlidingDrops(vec2 uv, float t) {
  vec2 grid = vec2(9.0, 1.4);
  vec2 st = uv * grid;
  float colId = floor(st.x);
  float speed = 0.35 + dkHash1(colId * 13.7) * 0.45;
  st.y += t * speed;
  vec2 id = floor(st);
  vec2 f = fract(st);
  float n = dkHash1(id.x * 3.71 + id.y * 91.3);
  float alive = step(0.45, n);
  // The drop's head sits low in its cell and wanders a little sideways.
  float x = 0.5 + (n - 0.5) * 0.55 + sin(st.y * 7.0 + n * 6.0) * 0.04;
  float headY = 0.25;
  vec2 hd = (f - vec2(x, headY)) * vec2(grid.y / grid.x * 6.2, 1.0);
  float head = smoothstep(0.075, 0.03, length(hd)) * alive;
  // A trail of tiny beads above the head.
  float trailY = fract((f.y - headY) * 9.0);
  vec2 td = vec2((f.x - x) * 4.2, trailY - 0.5) * vec2(1.0, 0.8);
  float trail = smoothstep(0.17, 0.06, length(td)) * step(headY, f.y) * smoothstep(1.0, headY, f.y) * alive * 0.75;
  float m = max(head, trail);
  return vec3(hd * head * 0.9 + vec2(td.x, 0.0) * trail * 0.02, m);
}

vec3 dkRain(vec2 uv, float t) {
  vec3 a = dkStaticDrops(uv, t);
  vec3 b = dkSlidingDrops(uv, t);
  vec3 c = dkStaticDrops(uv * 1.7 + 3.1, t * 1.3) * vec3(0.6, 0.6, 0.5);
  return vec3(a.xy + b.xy + c.xy, clamp(a.z + b.z + c.z, 0.0, 1.0));
}
`;

/* City at night, out of focus: layers of soft bokeh discs over a dark sky,
   a few moving car lights, and (Lights Out) a slow star field. */
export const CITY = /* glsl */ `
vec3 dkBokehLayer(vec2 uv, float scale, float radius, float density, float t, float seed) {
  vec2 st = uv * scale;
  vec2 id = floor(st);
  vec2 f = fract(st) - 0.5;
  vec3 col = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec3 h = dkHash3(id + o + seed);
    if (h.z > density) continue;
    vec2 c = o + (h.xy - 0.5) * 0.8;
    float d = length(f - c);
    float r = radius * (0.6 + h.x * 0.8);
    float disc = smoothstep(r, r * 0.45, d);
    float rim = smoothstep(r * 0.55, r * 0.95, d) * disc * 0.6;
    vec3 tint = h.y < 0.45 ? vec3(1.0, 0.62, 0.32) : h.y < 0.75 ? vec3(0.85, 0.9, 1.0) : h.y < 0.88 ? vec3(1.0, 0.32, 0.25) : vec3(0.35, 0.95, 0.9);
    float twinkle = 0.75 + 0.25 * sin(t * (0.5 + h.x * 2.0) + h.y * 40.0);
    col += tint * (disc * 0.5 + rim * 0.3) * twinkle * (0.15 + pow(h.x, 3.0) * 1.4);
  }
  return col;
}

vec3 dkCity(vec2 uv, float t, float stars) {
  vec3 sky = mix(vec3(0.006, 0.009, 0.02), vec3(0.012, 0.016, 0.034), smoothstep(-0.25, 0.7, uv.y));
  // Light pollution glows above the skyline.
  sky += vec3(0.05, 0.028, 0.022) * smoothstep(0.3, -0.35, uv.y);
  float city = smoothstep(0.42, 0.05, uv.y);
  vec3 col = sky;
  col += dkBokehLayer(uv, 6.0, 0.34, 0.26, t, 1.0) * city * 0.55;
  col += dkBokehLayer(uv + 1.7, 11.0, 0.3, 0.22, t, 7.0) * city * 0.3;
  col += dkBokehLayer(uv + 3.3, 3.6, 0.3, 0.18, t * 0.7, 13.0) * smoothstep(0.6, 0.0, uv.y) * 0.22;
  // Lights Out: the city dims and a star field fades in.
  if (stars > 0.0) {
    vec2 sp = uv * 60.0;
    vec3 sh = dkHash3(floor(sp));
    float star = smoothstep(0.08, 0.0, length(fract(sp) - 0.5 - (sh.xy - 0.5) * 0.6)) * step(0.82, sh.z);
    float band = exp(-pow((uv.y - uv.x * 0.35 - 0.2) * 3.2, 2.0)) * dkFbm(vec3(uv * 3.0, t * 0.01));
    vec3 galaxy = vec3(0.55, 0.62, 0.85) * band * 0.35 + vec3(0.9, 0.95, 1.0) * star * (0.6 + 0.4 * sin(t * 2.0 + sh.x * 30.0));
    col = mix(col, col * 0.25 + galaxy + sky * 0.6, stars);
  }
  return col;
}
`;

/* The window pane: the view outside is ray-cast onto a distant plane so it
   moves with parallax, refracted through the drops on the glass. */
export function createGlassMaterial({ farX = -14 } = {}) {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStars: { value: 0 }, uFarX: { value: farX }, uRain: { value: 1 }, uLevel: { value: 1 } },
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
      uniform float uTime, uStars, uFarX, uRain, uLevel;
      varying vec3 vWorld;
      varying vec2 vUv;
      ${NOISE}
      ${RAIN}
      ${CITY}
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        float t = (uFarX - cameraPosition.x) / min(dir.x, -0.05);
        vec3 hit = cameraPosition + dir * t;
        vec2 outside = vec2(-hit.z, hit.y - 1.6) * 0.16;
        vec2 glassUv = vec2(vWorld.z, vWorld.y);
        vec3 drops = uRain > 0.5 ? dkRain(glassUv, uTime) : vec3(0.0);
        vec3 base = dkCity(outside, uTime, uStars) * (0.82 - drops.z * 0.1);
        vec3 refracted = dkCity(outside - drops.xy * 0.9, uTime, uStars);
        vec3 col = mix(base, refracted * 0.95, drops.z * 0.9);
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
