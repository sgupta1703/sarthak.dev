import { Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import { procedural } from './procedural';

/* Procedural surfaces. Patterns are computed in object space, which for the
   merged static geometry is world space, so grain runs continuously across
   joined parts. Every factory caches by its arguments. */
const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

const AXES = { x: 'q = p.xyz;', y: 'q = p.yxz;', z: 'q = p.zyx;' };

/* Walnut-like wood: rings bent by fbm, fine fibers along the grain. */
export function wood({ light = '#6e4b33', dark = '#2f1d12', axis = 'x', rings = 26, roughness = 0.48, scale = 1 } = {}) {
  return cached(`wood:${light}:${dark}:${axis}:${rings}:${roughness}:${scale}`, () => procedural(new MeshStandardMaterial({ roughness }), {
    key: `wood-${axis}`,
    uniforms: { uLight: { value: new Color(light) }, uDark: { value: new Color(dark) }, uRings: { value: rings }, uRough: { value: roughness }, uScale: { value: scale } },
    pattern: `
      vec3 p = vDkPos * uScale; vec3 q; ${AXES[axis]}
      float wn = dkFbm(vec3(q.x * 1.2, q.y * 5.0, q.z * 5.0));
      float wr = 0.5 + 0.5 * sin(q.y * uRings + q.z * uRings * 0.63 + wn * 8.0);
      float wf = dkNoise(vec3(q.x * 4.0, q.y * 160.0, q.z * 160.0));
      float wv = clamp(wr * 0.62 + wf * 0.38, 0.0, 1.0);`,
    color: 'diffuseColor.rgb = mix(uDark, uLight, wv) * (0.82 + 0.36 * wn);',
    roughness: 'roughnessFactor = clamp(uRough + (wf - 0.5) * 0.16 + (wn - 0.5) * 0.12, 0.05, 1.0);',
    height: 'wv * 0.7 + wf * 0.3',
    bump: 0.0009,
  }));
}

/* Floor boards running toward the viewer, each with its own tint. */
export function planks({ light = '#5a4130', dark = '#2a1c13', roughness = 0.62 } = {}) {
  return cached(`planks:${light}:${dark}`, () => procedural(new MeshStandardMaterial({ roughness }), {
    key: 'planks',
    uniforms: { uLight: { value: new Color(light) }, uDark: { value: new Color(dark) }, uRough: { value: roughness } },
    pattern: `
      vec2 fp = vDkPos.xz;
      float pw = 0.145;
      float col = floor(fp.x / pw);
      float off = dkHash1(col * 7.13) * 1.7;
      float row = floor((fp.y + off) / 1.18);
      vec2 cell = vec2(fract(fp.x / pw), fract((fp.y + off) / 1.18));
      float seam = smoothstep(0.0, 0.02, cell.x) * smoothstep(1.0, 0.98, cell.x) * smoothstep(0.0, 0.004, cell.y) * smoothstep(1.0, 0.996, cell.y);
      float tint = dkHash1(col * 3.1 + row * 17.7);
      float grain = dkFbm(vec3(fp.x * 40.0, tint * 9.0, fp.y * 2.4));
      float fib = dkNoise(vec3(fp.x * 220.0, 1.0, fp.y * 9.0));`,
    color: 'diffuseColor.rgb = mix(uDark, uLight, grain * 0.7 + tint * 0.3) * (0.55 + 0.45 * seam) * (0.9 + fib * 0.2);',
    roughness: 'roughnessFactor = clamp(uRough + (fib - 0.5) * 0.2 - tint * 0.08, 0.1, 1.0);',
    height: 'seam * 0.8 + fib * 0.2',
    bump: 0.0011,
  }));
}

/* Painted plaster: low-frequency blotches and a fine stipple. */
export function plaster({ color = '#2b313b', roughness = 0.93 } = {}) {
  return cached(`plaster:${color}`, () => procedural(new MeshStandardMaterial({ color, roughness }), {
    key: 'plaster',
    uniforms: {},
    // The stipple fades with distance instead of sparkling.
    pattern: 'float pn = dkFbm(vDkPos * 2.6); float pf = mix(0.5, dkNoise(vDkPos * 260.0), dkDetail(vDkPos, 260.0));',
    color: 'diffuseColor.rgb *= 0.9 + 0.16 * pn;',
    roughness: 'roughnessFactor = clamp(roughnessFactor + (pf - 0.5) * 0.08, 0.0, 1.0);',
    height: 'pf',
    bump: 0.00035,
  }));
}

/* Brushed metal: streaks along one axis, scuffed roughness. */
export function metal({ color = '#9aa0a6', roughness = 0.38, axis = 'x', streak = 900 } = {}) {
  return cached(`metal:${color}:${roughness}:${axis}:${streak}`, () => procedural(new MeshStandardMaterial({ color, roughness, metalness: 1 }), {
    key: `metal-${axis}`,
    uniforms: { uStreak: { value: streak } },
    pattern: `vec3 p = vDkPos; vec3 q; ${AXES[axis]}
      float ms = dkNoise(vec3(q.x * 3.0, q.y * uStreak, q.z * uStreak));
      float mw = dkFbm(vDkPos * 14.0);`,
    color: 'diffuseColor.rgb *= 0.92 + 0.14 * ms;',
    roughness: 'roughnessFactor = clamp(roughnessFactor + (ms - 0.5) * 0.18 + (mw - 0.5) * 0.12, 0.04, 1.0);',
  }));
}

/* Matte plastic with a faint speckle and uneven wear. */
export function plastic({ color = '#1d1f23', roughness = 0.55, side } = {}) {
  return cached(`plastic:${color}:${roughness}:${side ?? ''}`, () => procedural(new MeshStandardMaterial({ color, roughness, ...(side !== undefined && { side }) }), {
    key: 'plastic',
    uniforms: {},
    pattern: 'float sp = dkNoise(vDkPos * 900.0); float sw = dkFbm(vDkPos * 9.0);',
    roughness: 'roughnessFactor = clamp(roughnessFactor + (sp - 0.5) * 0.12 + (sw - 0.5) * 0.14, 0.05, 1.0);',
    color: 'diffuseColor.rgb *= 0.95 + 0.08 * sw;',
  }));
}

/* Woven fabric for the desk mat, chair and ear pads. */
export function fabric({ color = '#22262d', roughness = 0.9, weave = 1400, plane = 'xz' } = {}) {
  return cached(`fabric:${color}:${weave}:${plane}`, () => procedural(new MeshPhysicalMaterial({ color, roughness, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new Color(color).offsetHSL(0, 0, 0.2) }), {
    key: `fabric-${plane}`,
    uniforms: { uWeave: { value: weave } },
    // |sin·sin| repeats at uWeave/π per unit; from afar it settles to its
    // mean (4/π²) instead of moiré.
    pattern: `vec2 wp = vDkPos.${plane} * uWeave;
      float fw = mix(0.405, abs(sin(wp.x) * sin(wp.y)), dkDetail(vDkPos, uWeave * 0.3183));
      float fn = dkFbm(vDkPos * 18.0);`,
    color: 'diffuseColor.rgb *= 0.86 + 0.12 * fw + 0.1 * fn;',
    roughness: 'roughnessFactor = clamp(roughnessFactor - fw * 0.06, 0.0, 1.0);',
    height: 'fw',
    bump: 0.00025,
  }));
}

export function cork() {
  return cached('cork', () => procedural(new MeshStandardMaterial({ color: '#9b7148', roughness: 0.96 }), {
    key: 'cork',
    uniforms: {},
    pattern: `float c1 = mix(0.5, dkNoise(vDkPos * 520.0), dkDetail(vDkPos, 520.0));
      float c2 = mix(0.5, dkNoise(vDkPos * 140.0 + 3.1), dkDetail(vDkPos, 140.0));
      float c3 = dkFbm(vDkPos * 9.0);`,
    color: 'diffuseColor.rgb *= mix(0.55, 1.18, c1 * 0.6 + c2 * 0.4) * (0.88 + 0.2 * c3);',
    height: 'c1 * 0.6 + c2 * 0.4',
    bump: 0.0007,
  }));
}

export function paper({ color = '#e9e4d8', roughness = 0.92, side } = {}) {
  return cached(`paper:${color}:${side ?? ''}`, () => procedural(new MeshStandardMaterial({ color, roughness, ...(side !== undefined && { side }) }), {
    key: 'paper',
    uniforms: {},
    pattern: 'float pp = dkNoise(vDkPos * 700.0); float pq = dkFbm(vDkPos * 30.0);',
    color: 'diffuseColor.rgb *= 0.95 + 0.05 * pp + 0.04 * pq;',
  }));
}

export function ceramic({ color = '#e8e2d6', roughness = 0.28 } = {}) {
  return cached(`ceramic:${color}`, () => new MeshPhysicalMaterial({ color, roughness, clearcoat: 0.7, clearcoatRoughness: 0.18 }));
}

export function rubber({ color = '#16181b', roughness = 0.75 } = {}) {
  return cached(`rubber:${color}`, () => new MeshStandardMaterial({ color, roughness }));
}

export function glass({ color = '#9fb4c8', opacity = 0.18, roughness = 0.04 } = {}) {
  return cached(`glass:${color}:${opacity}`, () => new MeshPhysicalMaterial({ color, roughness, metalness: 0, transparent: true, opacity, depthWrite: false, envMapIntensity: 1.4, side: DoubleSide }));
}

/* Unlit light sources (bulb, LEDs, fan rings). Values above 1 feed the bloom. */
export function glow(color, intensity = 3) {
  return cached(`glow:${color}:${intensity}`, () => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), toneMapped: false }));
}

/* A fresh (uncached) glow whose color can be animated. */
export function liveGlow(color, intensity = 3) {
  return new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), toneMapped: false });
}

export function solid(color, roughness = 0.6, metalness = 0) {
  return cached(`solid:${color}:${roughness}:${metalness}`, () => new MeshStandardMaterial({ color, roughness, metalness }));
}
