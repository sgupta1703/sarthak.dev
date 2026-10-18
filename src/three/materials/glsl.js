/* Shared GLSL: hashing, value noise, fbm and a procedural bump. */
export const NOISE = /* glsl */ `
float dkHash1(float n) { return fract(sin(n) * 43758.5453123); }
float dkHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec2 dkHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
vec3 dkHash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}
float dkNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dkHash(i + vec3(0, 0, 0)), dkHash(i + vec3(1, 0, 0)), f.x),
                 mix(dkHash(i + vec3(0, 1, 0)), dkHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dkHash(i + vec3(0, 0, 1)), dkHash(i + vec3(1, 0, 1)), f.x),
                 mix(dkHash(i + vec3(0, 1, 1)), dkHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float dkFbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * dkNoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
float dkNoise2(vec2 p) { return dkNoise(vec3(p, 0.5)); }
`;

/* Perturb the view-space normal by a procedural height (Mikkelsen's
   surface-gradient bump, as three's bumpmap chunk does with a texture). */
export const BUMP = /* glsl */ `
vec3 dkBump(vec3 surfPos, vec3 surfNorm, float h, float strength) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * strength * r1 + dFdy(h) * strength * r2);
  return normalize(abs(det) * surfNorm - grad);
}

// How much of a pattern with \`freq\` cycles per unit of p this pixel can show:
// 1 while it's well resolved, fading to 0 by half a cycle per pixel, where it
// would only alias into stipple or moire. Blend the pattern toward its mean.
float dkDetail(vec3 p, float freq) {
  return 1.0 - smoothstep(0.22, 0.5, length(fwidth(p)) * freq);
}
`;
