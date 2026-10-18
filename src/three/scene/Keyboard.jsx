import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { DESK, SPOTS } from '../config';
import { box, mergeByMaterial, part, rbox } from './geometry';
import { metal, plastic, liveGlow } from '../materials/library';
import { procedural } from '../materials/procedural';
import { accentColor } from '../theme';
import { ROWS, codeForChar } from './keymap';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

const U = 0.0185;
const CAP = U * 0.9;

function layout() {
  const keys = [];
  ROWS.forEach((row, r) => {
    let x = 0;
    const z = r === 0 ? 0 : (r + 0.25) * U;
    for (const [label, w, code] of row) {
      if (label !== null) keys.push({ label, w, code, x: x + (w * U) / 2, z, row: r });
      x += w * U;
    }
  });
  const width = 16 * U;
  const depth = 6.25 * U;
  for (const k of keys) { k.x -= width / 2; k.z -= depth / 2 - U / 2; }
  return { keys, width, depth };
}

/* One 64px cell per legend; wide keys keep their text small and left-aligned. */
function legendAtlas(keys) {
  const cell = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell * 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  const cells = new Map();
  keys.forEach((k) => {
    if (cells.has(k.label)) { k.cell = cells.get(k.label); return; }
    const index = cells.size;
    cells.set(k.label, index);
    k.cell = index;
    const cx = (index % 16) * cell;
    const cy = Math.floor(index / 16) * cell;
    const word = k.label.length > 1 && !/^F\d+$/.test(k.label);
    ctx.font = word ? '500 15px "Geist Mono", monospace' : /^F\d+$/.test(k.label) ? '500 17px "Geist Mono", monospace' : '500 30px "Geist", sans-serif';
    ctx.textAlign = word ? 'left' : 'center';
    ctx.fillText(k.label, word ? cx + 9 : cx + cell / 2, word ? cy + 18 : cy + cell / 2 + 1);
  });
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function keycapMaterial(atlas) {
  const mat = new MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  return procedural(mat, {
    key: 'keycap',
    uniforms: { uLegends: { value: atlas }, uLegendColor: { value: new Color('#d4dbe2') }, uGlow: { value: new Color('#000000') } },
    fragmentHead: 'varying vec4 vLegend;',
    pattern: `
      float legend = 0.0;
      if (vDkNormal.y > 0.7) {
        float w = vLegend.y;
        vec2 kp = vec2(vDkPos.x * w, vDkPos.z) / ${U.toFixed(5)};
        vec2 c = vLegend.z > 0.5 ? vec2(-(w - 1.0) * 0.5, 0.0) : vec2(0.0);
        vec2 luv = (kp - c) / 0.8 + 0.5;
        if (luv.x > 0.0 && luv.x < 1.0 && luv.y > 0.0 && luv.y < 1.0) {
          float cell = vLegend.x;
          vec2 at = (vec2(mod(cell, 16.0), floor(cell / 16.0)) + vec2(luv.x, luv.y)) / 16.0;
          legend = texture2D(uLegends, vec2(at.x, 1.0 - at.y)).r;
        }
      }
      float grit = dkNoise(vDkPos * 1500.0);`,
    color: 'diffuseColor.rgb = mix(diffuseColor.rgb, uLegendColor, legend);',
    roughness: 'roughnessFactor = clamp(roughnessFactor + (grit - 0.5) * 0.1 - legend * 0.1, 0.0, 1.0);',
    emissive: 'totalEmissiveRadiance += uGlow * legend;',
  });
}

export default function Keyboard() {
  const { keys, width, depth } = useMemo(layout, []);
  const glowRef = useRef();
  const lightRef = useRef();
  const state = useRef({ offset: new Float32Array(keys.length), velocity: new Float32Array(keys.length), target: new Float32Array(keys.length), held: new Set(), queued: new Set(), until: new Float64Array(keys.length), moving: true });

  const { mesh, caseGroup, glowMat, accent } = useMemo(() => {
    const atlas = legendAtlas(keys);
    const accent = accentColor();
    const material = keycapMaterial(atlas);
    const geometry = rbox(CAP, 0.0085, CAP, 0.0018, 2);
    const legend = new Float32Array(keys.length * 4);
    keys.forEach((k, i) => legend.set([k.cell, k.w, k.label.length > 1 && !/^F\d+$/.test(k.label) && k.w > 1 ? 1 : 0, 0], i * 4));
    geometry.setAttribute('aLegend', new InstancedBufferAttribute(legend, 4));
    material.onBeforeCompile = ((base) => (shader, renderer) => {
      base(shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aLegend;\nvarying vec4 vLegend;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLegend = aLegend;');
    })(material.onBeforeCompile);
    const mesh = new InstancedMesh(geometry, material, keys.length);
    mesh.name = 'keyboard-keys';
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const dark = new Color('#2a2e35');
    const mod = new Color('#1b1e23');
    keys.forEach((k, i) => {
      const special = k.code === 'Escape' || k.code === 'Enter';
      const modifier = k.w > 1 || k.row === 0 || /Arrow|Page|Home|End|Delete/.test(k.code);
      mesh.setColorAt(i, special ? accent.clone().multiplyScalar(0.55) : modifier ? mod : dark);
    });
    // Case and plate.
    const g = new Group();
    const shell = metal({ color: '#2a2d33', roughness: 0.42, axis: 'x', streak: 600 });
    part(g, rbox(width + 0.022, 0.016, depth + 0.022, 0.004, 3), shell, [0, 0.008, 0]).castShadow = true;
    part(g, box(width + 0.004, 0.002, depth + 0.004), plastic({ color: '#0d0e10', roughness: 0.8 }), [0, 0.0165, 0]);
    const caseGroup = mergeByMaterial(g);
    const glowMat = liveGlow(`#${accent.getHexString()}`, 2.2);
    return { mesh, caseGroup, glowMat, accent };
  }, [keys, width, depth]);

  const dummy = useMemo(() => new Object3D(), []);
  const place = (i) => {
    const k = keys[i];
    // Sculpted rows: each row a touch higher and tilted toward the typist.
    const rowLift = [0.0018, 0.0012, 0.0004, 0, 0.0004, 0.0006][k.row];
    const rowTilt = [-0.14, -0.1, -0.03, 0.02, 0.08, 0.1][k.row];
    dummy.position.set(k.x, 0.0215 + rowLift - state.current.offset[i] * 0.0036, k.z);
    dummy.rotation.set(rowTilt, 0, 0);
    dummy.scale.set(k.w + (k.w - 1) * 0.11, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };

  useEffect(() => {
    keys.forEach((_, i) => place(i));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    const index = new Map(keys.map((k, i) => [k.code, i]));
    const s = state.current;
    const press = (code) => {
      const i = index.get(code);
      if (i === undefined) return;
      s.held.add(i);
      s.queued.add(i);
      s.until[i] = performance.now() + 90;
      s.target[i] = 1;
      s.moving = true;
    };
    const release = (code) => {
      const i = index.get(code);
      if (i === undefined) return;
      s.held.delete(i);
      s.moving = true;
    };
    const releaseAll = () => { s.held.clear(); s.queued.clear(); s.until.fill(0); s.target.fill(0); s.moving = true; };
    desk.keyboard = {
      press,
      release,
      tap(code, ms = 90) {
        const i = index.get(code);
        if (i === undefined) return;
        s.queued.add(i);
        s.until[i] = Math.max(s.until[i], performance.now() + ms);
        s.target[i] = 1;
        s.moving = true;
      },
      tapChar(ch) { const code = codeForChar(ch); if (code) this.tap(code); },
      releaseAll,
    };
    // Capture physical events before typing anywhere transfers focus to the
    // terminal. A key released between frames still gets a visible stroke.
    const onDown = (e) => { if (useDesk.getState().phase === 'ready') press(e.code); };
    const onUp = (e) => release(e.code);
    const onVisibility = () => { if (document.hidden) releaseAll(); };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisibility);
      if (desk.keyboard?.press === press) desk.keyboard = null;
    };
  }, [keys, mesh]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((frame, dt) => {
    const s = state.current;
    const party = useDesk.getState().party;
    if (s.moving) {
      // A stiff spring with a little overshoot, like a real switch.
      // Small substeps keep the spring stable on slower devices.
      const elapsed = Math.min(dt, 0.05);
      const steps = Math.max(1, Math.ceil(elapsed / (1 / 120)));
      const step = elapsed / steps;
      const now = performance.now();
      let moving = false;
      for (let i = 0; i < keys.length; i++) {
        // Begin the visible pulse on a rendered frame, including after a
        // long frame where both DOM events have already been delivered.
        if (s.queued.has(i)) s.until[i] = Math.max(s.until[i], now + 90);
        s.target[i] = s.held.has(i) || now < s.until[i] ? 1 : 0;
        for (let j = 0; j < steps; j++) {
          const a = 1400 * (s.target[i] - s.offset[i]) - 38 * s.velocity[i];
          s.velocity[i] += a * step;
          s.offset[i] += s.velocity[i] * step;
        }
        if (s.target[i]) moving = true;
        if (Math.abs(s.velocity[i]) > 0.002 || Math.abs(s.target[i] - s.offset[i]) > 0.002) moving = true;
        place(i);
      }
      s.queued.clear();
      mesh.instanceMatrix.needsUpdate = true;
      s.moving = moving;
    }
    const t = frame.clock.elapsedTime;
    if (party) {
      glowMat.color.setHSL((t * 0.35) % 1, 0.9, 0.55).multiplyScalar(3);
      mesh.material.userData.dkUniforms.uGlow.value.setHSL((t * 0.35 + 0.5) % 1, 1, 0.5).multiplyScalar(1.6);
      if (lightRef.current) lightRef.current.color.copy(glowMat.color).multiplyScalar(0.3);
    } else {
      glowMat.color.copy(accent).multiplyScalar(2.2);
      mesh.material.userData.dkUniforms.uGlow.value.setRGB(0, 0, 0);
      if (lightRef.current) lightRef.current.color.copy(accent);
    }
    if (lightRef.current) lightRef.current.intensity = (party ? 0.5 : 0.18) * (0.4 + 0.6 * fx.light);
  });

  return (
    <group position={[SPOTS.keyboard[0], DESK.top + 0.0032, SPOTS.keyboard[2]]} rotation={[0.035, 0, 0]}>
      <primitive object={caseGroup} />
      <primitive object={mesh} />
      {/* Underglow: a thin strip round the case and a little light on the mat. */}
      <mesh ref={glowRef} material={glowMat} position={[0, 0.0012, 0]}>
        <boxGeometry args={[width + 0.027, 0.0016, depth + 0.027]} />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0.004, 0.02]} distance={0.32} decay={2} intensity={0.18} />
    </group>
  );
}
