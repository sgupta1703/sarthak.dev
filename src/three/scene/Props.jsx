import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Box3, CanvasTexture, Color, Group, MeshBasicMaterial, MeshStandardMaterial, Plane, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { DESK, SCREEN, SPOTS } from '../config';
import { box, cyl, lathe, mergeByMaterial, part, plane, rbox, sphere, torus } from './geometry';
import { ceramic, fabric, metal, paper, plastic, rubber, solid } from '../materials/library';
import { createSteamMaterial } from '../materials/steam';
import { drawNotebookLabel, drawNotepad, drawSticky } from './screens/labels';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  document.fonts?.ready.then(() => { draw(canvas); tex.needsUpdate = true; });
  return tex;
}

const at = (spot, dy = 0) => [spot[0], DESK.top + dy, spot[2]];

/* ─── Mug with steam ─────────────────────────────────────────────────────── */
export function Mug(props) {
  const steam = useMemo(createSteamMaterial, []);
  const body = useMemo(() => {
    const g = new Group();
    const cup = ceramic({ color: '#1f3b4d' });
    part(g, lathe([[0, 0], [0.036, 0], [0.04, 0.004], [0.042, 0.06], [0.043, 0.094], [0.039, 0.095], [0.038, 0.012], [0, 0.01]], 48), cup).castShadow = true;
    part(g, torus(0.026, 0.0065, 12, 28, Math.PI * 1.1), cup, [0.041, 0.05, 0], [0, 0, -Math.PI * 0.55]).castShadow = true;
    part(g, cyl(0.0375, 0.0375, 0.002, 40), solid('#1a0e08', 0.12, 0), [0, 0.078, 0]);
    return mergeByMaterial(g);
  }, []);
  const tap = useRef(0);
  useFrame((state) => {
    steam.uniforms.uTime.value = state.clock.elapsedTime;
    steam.uniforms.uLevel.value = 0.5 + 0.5 * fx.light;
    // A tap rocks the mug on its base for a moment.
    const k = (performance.now() - tap.current) / 700;
    body.rotation.z = k < 1 ? Math.sin(k * Math.PI * 5) * 0.035 * (1 - k) : 0;
  });
  return (
    <group position={at(SPOTS.mug)} rotation={[0, 0.6, 0]} {...props}>
      <primitive
        object={body}
        onClick={(e) => { e.stopPropagation(); tap.current = performance.now(); desk.sfx?.clink(); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      />
      <mesh material={steam} position={[0, 0.17, 0]} renderOrder={5}>
        <planeGeometry args={[0.07, 0.18, 1, 16]} />
      </mesh>
      <mesh material={steam} position={[0, 0.17, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={5}>
        <planeGeometry args={[0.06, 0.16, 1, 16]} />
      </mesh>
    </group>
  );
}

/* ─── Sticky note on the monitor's edge ──────────────────────────────────── */
export function Sticky(props) {
  const material = useMemo(() => paper({ color: '#ffffff' }).clone(), []);
  useEffect(() => { material.map = canvasTexture(384, 384, drawSticky); material.needsUpdate = true; }, [material]);
  const [x, y, z] = SCREEN.center;
  return (
    <mesh material={material} position={[x + SCREEN.width / 2 + 0.024, y - SCREEN.height / 2 + 0.03, z + 0.0012]} rotation={[0, 0, -0.07]} {...props}>
      <planeGeometry args={[0.07, 0.07]} />
    </mesh>
  );
}

/* ─── Résumé notebook ────────────────────────────────────────────────────── */
export function Notebook(props) {
  const body = useMemo(() => {
    const g = new Group();
    part(g, rbox(0.15, 0.017, 0.21, 0.004, 2), plastic({ color: '#141518', roughness: 0.62 }), [0, 0.0085, 0]).castShadow = true;
    part(g, box(0.143, 0.0135, 0.205), paper({ color: '#e6dfcf' }), [0.004, 0.0085, 0]);
    part(g, box(0.008, 0.0175, 0.211), rubber({ color: '#7a1f1b', roughness: 0.5 }), [0.055, 0.0086, 0]);
    const label = new MeshStandardMaterial({ map: canvasTexture(512, 256, drawNotebookLabel), roughness: 0.85 });
    part(g, plane(0.09, 0.045), label, [-0.012, 0.0174, -0.03], [-Math.PI / 2, 0, 0]);
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.notebook)} rotation={[0, -0.16, 0]} {...props}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Legal pad (tear a sheet to crumple it) ─────────────────────────────── */
/* Click the pad to tear off a sheet and crumple it (it's a physics prop). */
export function Notepad(props) {
  const body = useMemo(() => {
    const g = new Group();
    part(g, box(0.13, 0.008, 0.19), paper({ color: '#f1e48a' }), [0, 0.004, 0]).castShadow = true;
    const top = new MeshStandardMaterial({ color: '#c7b984', map: canvasTexture(400, 584, drawNotepad), roughness: 1 });
    part(g, plane(0.13, 0.19), top, [0, 0.0083, 0], [-Math.PI / 2, 0, 0]);
    part(g, box(0.132, 0.011, 0.02), solid('#7a2a26', 0.7), [0, 0.0055, -0.095]);
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.notepad)} rotation={[0, 0.22, 0]} {...props}
      onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); desk.toys?.tear(); }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Rolodex (FCI's directory) ──────────────────────────────────────────── */
export function Rolodex(props) {
  const body = useMemo(() => {
    const g = new Group();
    const frame = metal({ color: '#2b2e33', roughness: 0.4 });
    for (const x of [-0.05, 0.05]) part(g, torus(0.034, 0.0035, 8, 24, Math.PI), frame, [x, 0.004, 0], [0, Math.PI / 2, 0]);
    part(g, cyl(0.0025, 0.0025, 0.11, 10), frame, [0, 0.042, 0], [0, 0, Math.PI / 2]);
    part(g, cyl(0.012, 0.012, 0.008, 18), plastic({ color: '#a33a2a', roughness: 0.5 }), [0.059, 0.042, 0], [0, 0, Math.PI / 2]);
    // A fan of cards around the rod, a few pulled up.
    const cardMat = paper({ color: '#f1ece0' });
    for (let i = 0; i < 26; i++) {
      const a = -1.1 + (i / 25) * 2.2;
      const lift = i === 13 ? 0.012 : i === 9 ? 0.006 : 0;
      const card = part(g, box(0.09, 0.055, 0.0009), i % 6 === 0 ? paper({ color: '#cfe0f0' }) : cardMat, [0, 0.042, 0], [a, 0, 0]);
      card.geometry = card.geometry.clone().translate(0, 0.03 + lift, 0);
    }
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.rolodex)} rotation={[0, 0.45, 0]} {...props}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Headphones on a stand ──────────────────────────────────────────────── */
export function Headphones(props) {
  const body = useMemo(() => {
    const g = new Group();
    const steel = metal({ color: '#8b8f95', roughness: 0.3, axis: 'y' });
    // A small steel hook screwed under the shelf: a stem, then an arm forward.
    part(g, box(0.026, 0.003, 0.026), steel, [0, -0.0015, -0.012]);
    part(g, cyl(0.0028, 0.0028, 0.026, 10), steel, [0, -0.016, -0.012]);
    part(g, cyl(0.0028, 0.0028, 0.034, 10), steel, [0, -0.029, 0.004], [Math.PI / 2, 0, 0]);
    part(g, cyl(0.0028, 0.0028, 0.012, 10), steel, [0, -0.024, 0.02]);
    const shell = plastic({ color: '#16171a', roughness: 0.4 });
    const pad = fabric({ color: '#24262b', plane: 'xy', weave: 900 });
    const yoke = metal({ color: '#2f3237', roughness: 0.35, axis: 'y' });
    // The headband rests on the hook's arm, cups hanging either side.
    // The band's inner apex rests on top of the hook's arm (y -0.029, r 0.0028).
    const c = -0.106;
    part(g, torus(0.088, 0.008, 10, 40, Math.PI * 1.08), shell, [0, c, 0], [0, 0, -Math.PI * 0.04]).castShadow = true;
    part(g, torus(0.084, 0.006, 8, 40, Math.PI * 0.9), pad, [0, c, 0], [0, 0, Math.PI * 0.05]);
    for (const side of [-1, 1]) {
      const x = side * 0.09;
      part(g, cyl(0.043, 0.043, 0.03, 32), shell, [x, c - 0.082, 0], [0, 0, Math.PI / 2]).castShadow = true;
      part(g, torus(0.034, 0.012, 12, 32), pad, [x - side * 0.02, c - 0.082, 0], [0, Math.PI / 2, 0]);
      part(g, box(0.006, 0.05, 0.01), yoke, [x, c - 0.037, 0]);
    }
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={SPOTS.headphones} rotation={[0, 0.12, 0]} {...props}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Digital clock under the monitor, on the visitor's time ──────────────── */
// Seven-segment digits: which of a–g light up for each numeral.
const SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const LED = '#ff6a45';

function drawClock(ctx, now) {
  const { width: W, height: H } = ctx.canvas;
  ctx.fillStyle = '#060708';
  ctx.fillRect(0, 0, W, H);
  const hours = now.getHours() % 12 || 12;
  const text = `${hours < 10 ? ' ' : Math.floor(hours / 10)}${hours % 10}${String(now.getMinutes()).padStart(2, '0')}`;
  const dw = 92, dh = 150, t = 17, top = (H - dh) / 2;
  const seg = (x, y, key, lit) => {
    ctx.fillStyle = lit ? LED : 'rgba(255, 106, 69, 0.07)';
    const r = t / 2;
    const bar = (x0, y0, w, h) => { ctx.beginPath(); ctx.roundRect(x0, y0, w, h, r); ctx.fill(); };
    const k = { a: [x + t * 0.6, y, dw - t * 1.2, t], g: [x + t * 0.6, y + dh / 2 - t / 2, dw - t * 1.2, t], d: [x + t * 0.6, y + dh - t, dw - t * 1.2, t],
      f: [x, y + t * 0.6, t, dh / 2 - t * 0.9], b: [x + dw - t, y + t * 0.6, t, dh / 2 - t * 0.9],
      e: [x, y + dh / 2 + t * 0.3, t, dh / 2 - t * 0.9], c: [x + dw - t, y + dh / 2 + t * 0.3, t, dh / 2 - t * 0.9] }[key];
    bar(...k);
  };
  const digit = (x, ch) => {
    const on = ch === ' ' ? '' : SEGMENTS[+ch];
    for (const key of 'abcdefg') seg(x, top, key, on.includes(key));
  };
  // A slight forward slant, like a real LED face.
  ctx.save();
  ctx.transform(1, 0, -0.08, 1, 12, 0);
  digit(46, text[0]);
  digit(156, text[1]);
  ctx.fillStyle = now.getSeconds() % 2 ? 'rgba(255, 106, 69, 0.12)' : LED;
  for (const y of [top + dh * 0.3, top + dh * 0.7]) { ctx.beginPath(); ctx.arc(275, y, 9, 0, Math.PI * 2); ctx.fill(); }
  digit(312, text[2]);
  digit(422, text[3]);
  ctx.restore();
  ctx.fillStyle = LED;
  ctx.font = '600 26px "Geist Mono", ui-monospace, monospace';
  ctx.fillText(now.getHours() < 12 ? 'AM' : 'PM', 540, top + 26);
}

export function DeskClock() {
  const { body, display, ctx, tex } = useMemo(() => {
    const g = new Group();
    const shell = plastic({ color: '#141518', roughness: 0.35 });
    // A small slab leaning back a little, on a rubber strip.
    part(g, rbox(0.112, 0.046, 0.032, 0.008, 4), shell, [0, 0.027, 0], [-0.12, 0, 0]).castShadow = true;
    part(g, box(0.1, 0.004, 0.026), rubber({ color: '#0d0e10' }), [0, 0.002, -0.002]);
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 200;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    // Unlit and a little above 1, so the lit segments glow.
    const display = new MeshBasicMaterial({ map: tex, color: new Color(1.6, 1.6, 1.6), toneMapped: false });
    return { body: mergeByMaterial(g), display, ctx: canvas.getContext('2d'), tex };
  }, []);
  const shown = useRef('');
  useFrame(() => {
    const now = new Date();
    const key = `${now.getHours()}:${now.getMinutes()}:${now.getSeconds() % 2}`;
    if (key === shown.current) return;
    shown.current = key;
    drawClock(ctx, now);
    tex.needsUpdate = true;
  });
  useEffect(() => () => { tex.dispose(); display.dispose(); }, [tex, display]);
  return (
    <group position={at(SPOTS.deskClock)}>
      <primitive object={body} />
      {/* On the slab's front face, which leans back with it. */}
      <mesh material={display} position={[0, 0.027 + 0.0164 * Math.sin(0.12), 0.0164 * Math.cos(0.12)]} rotation={[-0.12, 0, 0]}>
        <planeGeometry args={[0.096, 0.032]} />
      </mesh>
    </group>
  );
}

/* ─── Mouse on its own small pad: drag it around, but only within the pad ─── */
const PAD = 0.15;      // the pad's side, metres
const TRAVEL = 0.045;  // how far the mouse may slide from the pad's centre
export function Mouse() {
  const { camera, gl } = useThree();
  const group = useRef();
  const drag = useRef(null);
  const offset = useRef({ x: 0, z: 0 });
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), -(DESK.top + 0.02)), []);
  const { body, pad } = useMemo(() => {
    const g = new Group();
    const shell = part(g, sphere(0.5, 32, 20), plastic({ color: '#1a1c20', roughness: 0.38 }), [0, 0, 0], [0, 0, 0], [0.062, 0.042, 0.118]);
    shell.castShadow = true;
    part(g, cyl(0.004, 0.004, 0.005, 16), rubber({ color: '#3a3d43' }), [0, 0.02, -0.025], [0, 0, Math.PI / 2]);
    part(g, box(0.06, 0.002, 0.0009), solid('#0a0b0c', 0.5), [0, 0.0, 0.0]);
    const p = new Group();
    part(p, rbox(PAD, 0.002, PAD, 0.001, 2), fabric({ color: '#101317', weave: 1300 }), [0, 0.001, 0]);
    return { body: mergeByMaterial(g), pad: mergeByMaterial(p, { receiveShadow: true }) };
  }, []);
  const place = () => group.current?.position.set(SPOTS.mouse[0] + offset.current.x, DESK.top + 0.005, SPOTS.mouse[2] + offset.current.z);

  useEffect(() => {
    const ray = new Raycaster();
    const ndc = new Vector2();
    const hit = new Vector3();
    const clamp = (v) => Math.max(-TRAVEL, Math.min(TRAVEL, v));
    const move = (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      offset.current = { x: clamp(d.from.x + hit.x - d.grab.x), z: clamp(d.from.z + hit.z - d.grab.z) };
      place();
    };
    const up = (e) => {
      const d = drag.current;
      if (!d || (e?.pointerId !== undefined && e.pointerId !== d.pointerId)) return;
      drag.current = null;
      if (d.capture?.hasPointerCapture?.(d.pointerId)) d.capture.releasePointerCapture(d.pointerId);
      document.body.style.cursor = '';
      if (useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
    desk.mouse = { reset() { offset.current = { x: 0, z: 0 }; place(); }, offset: () => ({ ...offset.current }) };
    return () => {
      up();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
      desk.mouse = null;
    };
  }, [camera, gl, plane]);

  return (
    <>
      <primitive object={pad} position={[SPOTS.mouse[0], DESK.top + 0.0005, SPOTS.mouse[2]]} />
      <group ref={group} position={[SPOTS.mouse[0], DESK.top + 0.005, SPOTS.mouse[2]]} rotation={[0, -0.12, 0]}
        onPointerOver={() => { if (!drag.current) document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { if (!drag.current) document.body.style.cursor = ''; }}
        onPointerDown={(e) => {
          if (useDesk.getState().phase !== 'ready' || !e.ray.intersectPlane(plane, new Vector3())) return;
          e.stopPropagation();
          if (desk.controls) desk.controls.enabled = false;
          e.target.setPointerCapture?.(e.pointerId);
          drag.current = { pointerId: e.pointerId, capture: e.target, grab: e.ray.intersectPlane(plane, new Vector3()), from: { ...offset.current } };
          document.body.style.cursor = 'grabbing';
        }}>
        <primitive object={body} />
      </group>
    </>
  );
}

/* ─── Pencil cup (CC0, Poly Haven); its loose pens are toys ──────────────────────────────── */
export function Stationery() {
  const { scene } = useGLTF('/3d/models/stationery.glb', false, true);
  const { cup, loose } = useMemo(() => {
    const src = scene.clone(true);
    src.updateMatrixWorld(true);
    const parts = {};
    src.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; parts[o.parent?.name || o.name] = o; parts[o.name] = o; } });
    const byName = (k) => Object.entries(parts).find(([n]) => n.includes(k))?.[1];
    const cup = new Group();
    const cupMesh = byName('pencilcup');
    const fit = (mesh) => {
      const bounds = new Box3().setFromObject(mesh);
      const center = bounds.getCenter(new Vector3());
      const m = mesh.clone();
      mesh.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      m.position.sub(center);
      const g = new Group();
      g.add(m);
      return { g, size: bounds.getSize(new Vector3()) };
    };
    if (cupMesh) {
      const { g, size } = fit(cupMesh);
      g.position.y = size.y / 2;
      cup.add(g);
      // Pencils standing in the cup, leaning out.
      ['pencil_new_a', 'pencil_new_b', 'pen_fancy', 'pencil_old'].forEach((n, i) => {
        const p = byName(n);
        if (!p) return;
        const f = fit(p);
        f.g.rotation.z = Math.PI / 2 + (i - 1.5) * 0.12;
        f.g.rotation.y = i * 1.4;
        f.g.position.set((i - 1.5) * 0.006, size.y * 0.35 + f.size.x * 0.5, (i % 2) * 0.006);
        cup.add(f.g);
      });
    }
    return { cup, loose: [] };
  }, [scene]);
  useEffect(() => { desk.pens = loose; }, [loose]);
  return (
    <group>
      <primitive object={cup} position={at(SPOTS.pencils)} />
      {loose.map((p, i) => <primitive key={i} object={p} />)}
    </group>
  );
}

export default function Props() {
  return (
    <group>
      <Mug />
      <Notebook />
      <Notepad />
      <Sticky />
      <Rolodex />
      <Headphones />
      <Mouse />
      <Stationery />
    </group>
  );
}
