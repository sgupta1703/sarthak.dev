import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, LoadingManager, MirroredRepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';
import { DESK, ROOM, WINDOW, COLORS } from '../config';
import { box, part, plane, mergeByMaterial, rbox } from './geometry';
import { plaster, planks, solid, fabric, wood } from '../materials/library';
import { createGlassMaterial, createMoonPatchMaterial } from '../materials/window';
import { fx } from '../fx';
import { useDesk } from '../store';

const WALL_T = 0.12;
const MOON_DIR = [0.7, -0.63, -0.34];
const COARSE_POINTER = window.matchMedia('(pointer: coarse)').matches;

// The city photo decodes off the main thread as an ImageBitmap where that's
// reliable (the same browser cut-offs as three's GLTFLoader), otherwise as an
// <img>, which decodes on the main thread when it's first uploaded.
const UA = navigator.userAgent;
const SAFARI = /^((?!chrome|android).)*safari/i.test(UA) ? +(UA.match(/Version\/(\d+)/)?.[1] ?? 0) : null;
const FIREFOX = /Firefox\/(\d+)/.test(UA) ? +UA.match(/Firefox\/(\d+)/)[1] : null;
const BITMAPS = typeof createImageBitmap === 'function' && !(SAFARI !== null && SAFARI < 17) && !(FIREFOX !== null && FIREFOX < 98);

function loadPhoto(url, signal) {
  if (!BITMAPS) {
    return new Promise((resolve, reject) => { new TextureLoader(new LoadingManager()).load(url, resolve, undefined, reject); });
  }
  return fetch(url, { signal })
    .then((res) => {
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res.blob();
    })
    // Flipped here because WebGL ignores flipY for bitmaps.
    .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY' }))
    .then((bitmap) => {
      const texture = new Texture(bitmap);
      texture.flipY = false;
      texture.needsUpdate = true;
      return texture;
    });
}

function disposePhoto(texture) {
  texture.dispose();
  texture.image?.close?.();
}

function buildShell() {
  const g = new Group();
  const wall = plaster({ color: '#262c36' });
  const trim = solid('#c9c4ba', 0.5);
  const width = ROOM.right - ROOM.left;
  const depth = ROOM.front - ROOM.back;
  const cx = (ROOM.left + ROOM.right) / 2;
  const cz = (ROOM.back + ROOM.front) / 2;

  part(g, plane(width, depth), planks(), [cx, 0, cz], [-Math.PI / 2, 0, 0]);
  part(g, plane(width, depth), solid('#14171c', 0.95), [cx, ROOM.ceiling, cz], [Math.PI / 2, 0, 0]);
  part(g, plane(width, ROOM.ceiling), wall, [cx, ROOM.ceiling / 2, ROOM.back]);
  part(g, plane(depth, ROOM.ceiling), wall, [ROOM.right, ROOM.ceiling / 2, cz], [0, -Math.PI / 2, 0]);
  part(g, plane(width, ROOM.ceiling), wall, [cx, ROOM.ceiling / 2, ROOM.front], [0, Math.PI, 0]);

  // Left wall, built around the window opening.
  const L = ROOM.left;
  const rot = [0, Math.PI / 2, 0];
  const zBack = ROOM.back;
  const zFront = ROOM.front;
  part(g, plane(WINDOW.z0 - zBack, ROOM.ceiling), wall, [L, ROOM.ceiling / 2, (zBack + WINDOW.z0) / 2], rot);
  part(g, plane(zFront - WINDOW.z1, ROOM.ceiling), wall, [L, ROOM.ceiling / 2, (WINDOW.z1 + zFront) / 2], rot);
  part(g, plane(WINDOW.z1 - WINDOW.z0, WINDOW.y0), wall, [L, WINDOW.y0 / 2, (WINDOW.z0 + WINDOW.z1) / 2], rot);
  part(g, plane(WINDOW.z1 - WINDOW.z0, ROOM.ceiling - WINDOW.y1), wall, [L, (WINDOW.y1 + ROOM.ceiling) / 2, (WINDOW.z0 + WINDOW.z1) / 2], rot);

  // Window reveal (the wall's thickness), frame, mullions and sill.
  const wz = WINDOW.z1 - WINDOW.z0;
  const wy = WINDOW.y1 - WINDOW.y0;
  const mz = (WINDOW.z0 + WINDOW.z1) / 2;
  const my = (WINDOW.y0 + WINDOW.y1) / 2;
  const reveal = solid('#2c323c', 0.85);
  part(g, plane(WALL_T, wz), reveal, [L - WALL_T / 2, WINDOW.y1, mz], [Math.PI / 2, 0, 0]);
  part(g, plane(WALL_T, wy), reveal, [L - WALL_T / 2, my, WINDOW.z0], [0, 0, 0]);
  part(g, plane(WALL_T, wy), reveal, [L - WALL_T / 2, my, WINDOW.z1], [0, Math.PI, 0]);
  const frame = solid('#d8d4cc', 0.42);
  const fx0 = L - WALL_T + 0.035;
  part(g, box(0.05, 0.05, wz), frame, [fx0, WINDOW.y1 - 0.025, mz]);
  part(g, box(0.05, 0.05, wz), frame, [fx0, WINDOW.y0 + 0.025, mz]);
  part(g, box(0.05, wy, 0.05), frame, [fx0, my, WINDOW.z0 + 0.025]);
  part(g, box(0.05, wy, 0.05), frame, [fx0, my, WINDOW.z1 - 0.025]);
  part(g, box(0.04, wy - 0.1, 0.034), frame, [fx0, my, mz]);
  part(g, box(0.04, 0.034, wz - 0.1), frame, [fx0, WINDOW.y0 + wy * 0.58, mz]);
  part(g, box(WALL_T + 0.09, 0.03, wz + 0.12), solid('#cfcac0', 0.4), [L - WALL_T / 2 + 0.045, WINDOW.y0 - 0.015, mz]);

  // Baseboards.
  part(g, box(width, 0.09, 0.015), trim, [cx, 0.045, ROOM.back + 0.0075]);
  part(g, box(0.015, 0.09, depth), trim, [L + 0.0075, 0.045, cz]);

  // A rug in front of the desk.
  part(g, rbox(1.5, 0.012, 1.15, 0.006, 2), fabric({ color: '#3a3330', weave: 520 }), [0.42, 0.006, 0.95]);
  return mergeByMaterial(g, { receiveShadow: true });
}

/* The desk's slab and frame live here too: they're part of the room's bones. */
function buildDesk() {
  const g = new Group();
  const w = DESK.x1 - DESK.x0;
  const d = DESK.z1 - DESK.z0;
  const cx = (DESK.x0 + DESK.x1) / 2;
  const cz = (DESK.z0 + DESK.z1) / 2;
  const top = part(g, rbox(w, DESK.thickness, d, 0.006, 3), wood({ light: '#7a5538', dark: '#2c1b10', axis: 'x', rings: 22 }), [cx, DESK.top - DESK.thickness / 2, cz]);
  top.castShadow = true;
  const steel = solid('#17191c', 0.4, 0.8);
  for (const x of [DESK.x0 + 0.06, DESK.x1 - 0.06]) {
    part(g, box(0.05, DESK.top - DESK.thickness - 0.03, 0.05), steel, [x, (DESK.top - DESK.thickness) / 2 + 0.015, cz]);
    part(g, box(0.06, 0.025, d - 0.06), steel, [x, 0.0125, cz]);
    part(g, box(0.06, 0.03, d - 0.08), steel, [x, DESK.top - DESK.thickness - 0.015, cz]);
  }
  part(g, box(w - 0.14, 0.05, 0.03), steel, [cx, DESK.top - DESK.thickness - 0.03, DESK.z0 + 0.06]);
  // Desk mat under the keyboard and mouse.
  part(g, rbox(0.92, 0.003, 0.4, 0.0015, 2), fabric({ color: '#1b1f26', weave: 1800 }), [-0.02, DESK.top + 0.0015, 0.1]);
  return mergeByMaterial(g, { receiveShadow: true });
}

export function MoonPatches() {
  const material = useMemo(() => createMoonPatchMaterial({ windowX: ROOM.left - WALL_T + 0.05, ...WINDOW, color: COLORS.moon, direction: MOON_DIR }), []);
  useFrame((state) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    const s = useDesk.getState();
    u.uStrength.value = 0.05 * fx.light * (s.lights ? 1 : 0.6);
    u.uRain.value = s.quality === 'low' ? 0 : 1;
  });
  const w = DESK.x1 - DESK.x0;
  return (
    <group>
      <mesh material={material} position={[(DESK.x0 + DESK.x1) / 2, DESK.top + 0.0035, (DESK.z0 + DESK.z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[w, DESK.z1 - DESK.z0]} />
      </mesh>
      <mesh material={material} position={[ROOM.left + 1.2, 1.3, ROOM.back + 0.002]} renderOrder={2}>
        <planeGeometry args={[2.4, 2.6]} />
      </mesh>
      <mesh material={material} position={[ROOM.left + 1.6, 0.002, 0.8]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[3.2, 2.8]} />
      </mesh>
    </group>
  );
}

/* The window pane, a hotspot of its own: San Diego at night (see
   materials/window.js) behind rain on the glass. */
export function Window() {
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => createGlassMaterial(), []);
  // The 2048px photo looks the same at the size the window is usually seen.
  // The 4096px one (2MB, about 60MB of GPU memory with mipmaps) loads only on
  // High, on a desktop, once the window is hovered or in focus.
  const big = useDesk((s) => s.quality === 'high') && !COARSE_POINTER;
  const asked = useDesk((s) => s.focus === 'window' || s.hovered === 'window');
  const [sharp, setSharp] = useState(false);
  useEffect(() => { if (big && asked) setSharp(true); }, [big, asked]);
  const url = big && sharp ? '/3d/city-san-diego.webp' : '/3d/city-san-diego-2k.webp';
  // It loads outside the default loading manager, so entering the desk never
  // waits for it; it fades in over a plain night sky when ready. Uploading it
  // costs a frame, so it goes to the GPU only while the camera is still. A
  // change of photo keeps showing the old one until the new one is in.
  useEffect(() => {
    const abort = new AbortController();
    let pending = null;
    let unsubscribe = () => {};
    loadPhoto(url, abort.signal).then((city) => {
      if (abort.signal.aborted) { disposePhoto(city); return; }
      city.colorSpace = SRGBColorSpace;
      city.wrapS = MirroredRepeatWrapping;
      city.anisotropy = gl.capabilities.getMaxAnisotropy();
      pending = city;
      const swap = () => {
        const s = useDesk.getState();
        if (s.phase === 'entering' || s.phase === 'exiting' || s.transit) return;
        unsubscribe();
        gl.initTexture(city);
        const previous = material.uniforms.uCity.value;
        material.uniforms.uCity.value = city;
        pending = null;
        if (previous) disposePhoto(previous);
      };
      unsubscribe = useDesk.subscribe(swap);
      swap();
    }).catch(() => { /* no photo: the night sky stays */ });
    return () => {
      abort.abort();
      unsubscribe();
      if (pending) disposePhoto(pending);
    };
  }, [gl, material, url]);
  useEffect(() => () => {
    const city = material.uniforms.uCity.value;
    if (city) disposePhoto(city);
  }, [material]);
  useFrame((state, dt) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uCityMix.value = Math.min(1, u.uCityMix.value + (u.uCity.value ? dt * 1.5 : 0));
    const s = useDesk.getState();
    u.uStars.value += ((s.lightsOut ? 1 : 0) - u.uStars.value) * 0.02;
    u.uRain.value = s.quality === 'low' ? 0 : 1;
    // Low has no tone-mapping pass to lift the photo, so it gets more gain.
    u.uGain.value = s.quality === 'low' ? 2.2 : 1;
    u.uLevel.value = 0.35 + 0.65 * fx.light;
  });
  return (
    <mesh material={material} position={[ROOM.left - WALL_T + 0.04, (WINDOW.y0 + WINDOW.y1) / 2, (WINDOW.z0 + WINDOW.z1) / 2]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[WINDOW.z1 - WINDOW.z0, WINDOW.y1 - WINDOW.y0]} />
    </mesh>
  );
}

export default function Room() {
  const shell = useMemo(buildShell, []);
  const deskFrame = useMemo(buildDesk, []);
  return (
    <group>
      <primitive object={shell} />
      <primitive object={deskFrame} />
      <MoonPatches />
    </group>
  );
}
