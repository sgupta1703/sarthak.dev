import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Box3, CanvasTexture, Group, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { DESK, SCREEN, SPOTS } from '../config';
import { box, cyl, lathe, mergeByMaterial, part, plane, rbox, sphere, torus } from './geometry';
import { ceramic, fabric, metal, paper, plastic, rubber, solid } from '../materials/library';
import { createSteamMaterial } from '../materials/steam';
import { drawCanLabel, drawNotebookLabel, drawNotepad, drawSticky } from './screens/labels';
import { fx } from '../fx';
import { desk } from '../store';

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
  useFrame((state) => {
    steam.uniforms.uTime.value = state.clock.elapsedTime;
    steam.uniforms.uLevel.value = 0.5 + 0.5 * fx.light;
  });
  return (
    <group position={at(SPOTS.mug)} rotation={[0, 0.6, 0]} {...props}>
      <primitive object={body} />
      <mesh material={steam} position={[0, 0.17, 0]} renderOrder={5}>
        <planeGeometry args={[0.07, 0.18, 1, 16]} />
      </mesh>
      <mesh material={steam} position={[0, 0.17, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={5}>
        <planeGeometry args={[0.06, 0.16, 1, 16]} />
      </mesh>
    </group>
  );
}

/* ─── Cans ───────────────────────────────────────────────────────────────── */
const CAN_PROFILE = [[0, 0], [0.026, 0], [0.031, 0.006], [0.033, 0.014], [0.033, 0.108], [0.029, 0.118], [0.027, 0.122], [0.025, 0.1225], [0, 0.121]];
function useCanMaterials() {
  return useMemo(() => [
    new MeshStandardMaterial({ map: canvasTexture(1024, 512, (c) => drawCanLabel(c)), metalness: 0.75, roughness: 0.28 }),
    new MeshStandardMaterial({ map: canvasTexture(1024, 512, (c) => drawCanLabel(c, { base: '#3c1f2e', accent: '#7fe0c4', name: 'LATE LAB', sub: 'citrus seltzer' })), metalness: 0.75, roughness: 0.28 }),
  ], []);
}
// Lathe UVs follow profile points, not height; remap v so the label wraps evenly.
const canGeometry = () => {
  const g = lathe(CAN_PROFILE, 40);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / 0.1225);
  return g;
};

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
export function Notepad(props) {
  const body = useMemo(() => {
    const g = new Group();
    part(g, box(0.13, 0.008, 0.19), paper({ color: '#f1e48a' }), [0, 0.004, 0]).castShadow = true;
    const top = new MeshStandardMaterial({ map: canvasTexture(400, 584, drawNotepad), roughness: 0.9 });
    part(g, plane(0.13, 0.19), top, [0, 0.0083, 0], [-Math.PI / 2, 0, 0]);
    part(g, box(0.132, 0.011, 0.02), solid('#7a2a26', 0.7), [0, 0.0055, -0.095]);
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.notepad)} rotation={[0, 0.22, 0]} {...props}>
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
    <group position={at(SPOTS.rolodex)} rotation={[0, -0.5, 0]} {...props}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Headphones on a stand ──────────────────────────────────────────────── */
export function Headphones(props) {
  const body = useMemo(() => {
    const g = new Group();
    const alu = metal({ color: '#2f3237', roughness: 0.35, axis: 'y' });
    part(g, lathe([[0, 0], [0.055, 0], [0.056, 0.006], [0.05, 0.012], [0, 0.012]], 40), alu).castShadow = true;
    part(g, cyl(0.007, 0.007, 0.25, 16), alu, [0, 0.135, 0]).castShadow = true;
    part(g, torus(0.03, 0.007, 10, 24, Math.PI), alu, [0, 0.26, 0], [0, 0, 0]);
    const shell = plastic({ color: '#16171a', roughness: 0.4 });
    const pad = fabric({ color: '#24262b', plane: 'xy', weave: 900 });
    // Headband draped over the hanger, cups hanging either side.
    part(g, torus(0.088, 0.008, 10, 40, Math.PI * 1.08), shell, [0, 0.212, 0], [0, 0, -Math.PI * 0.04]).castShadow = true;
    part(g, torus(0.084, 0.006, 8, 40, Math.PI * 0.9), pad, [0, 0.212, 0], [0, 0, Math.PI * 0.05]);
    for (const side of [-1, 1]) {
      const x = side * 0.09;
      part(g, cyl(0.043, 0.043, 0.03, 32), shell, [x, 0.13, 0], [0, 0, Math.PI / 2]).castShadow = true;
      part(g, torus(0.034, 0.012, 12, 32), pad, [x - side * 0.02, 0.13, 0], [0, Math.PI / 2, 0]);
      part(g, box(0.006, 0.05, 0.01), alu, [x, 0.175, 0]);
    }
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.headphones)} rotation={[0, -0.35, 0]} {...props}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Mouse ──────────────────────────────────────────────────────────────── */
export function Mouse() {
  const body = useMemo(() => {
    const g = new Group();
    const shell = part(g, sphere(0.5, 32, 20), plastic({ color: '#1a1c20', roughness: 0.38 }), [0, 0, 0], [0, 0, 0], [0.062, 0.042, 0.118]);
    shell.castShadow = true;
    part(g, cyl(0.004, 0.004, 0.005, 16), rubber({ color: '#3a3d43' }), [0, 0.02, -0.025], [0, 0, Math.PI / 2]);
    part(g, box(0.06, 0.002, 0.0009), solid('#0a0b0c', 0.5), [0, 0.0, 0.0]);
    return mergeByMaterial(g);
  }, []);
  return (
    <group position={at(SPOTS.mouse, 0.003)} rotation={[0, -0.12, 0]}>
      <primitive object={body} />
    </group>
  );
}

/* ─── Rubber duck (CC0, Poly Haven) ──────────────────────────────────────── */
export function Duck(props) {
  const { scene } = useGLTF('/3d/models/duck.glb', false, true);
  const model = useMemo(() => {
    const m = scene.clone(true);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return m;
  }, [scene]);
  return <primitive object={model} position={at(SPOTS.duck)} rotation={[0, -0.6, 0]} scale={0.24} {...props} />;
}

/* ─── Pencil cup and pens (CC0, Poly Haven) ──────────────────────────────── */
// [x, z, rotation, lift]: one pen on the legal pad, one beside the keyboard.
const PEN_SPOTS = [[-0.35, 0.25, 0.45, 0.0084], [-0.24, 0.205, 1.35, 0]];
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
    const loose = ['pen_red', 'pen_blue'].map((n, i) => {
      const p = byName(n);
      if (!p) return null;
      const f = fit(p);
      const [x, z, rot, lift] = PEN_SPOTS[i];
      f.g.position.set(x, DESK.top + f.size.y / 2 + lift, z);
      f.g.rotation.y = rot;
      return f.g;
    }).filter(Boolean);
    return { cup, loose };
  }, [scene]);
  useEffect(() => { desk.pens = loose; }, [loose]);
  return (
    <group>
      <primitive object={cup} position={[-0.75, DESK.top, 0.26]} />
      {loose.map((p, i) => <primitive key={i} object={p} />)}
    </group>
  );
}

/* ─── Cans (rest pose; phase 5 hands them to physics) ────────────────────── */
export function Cans() {
  const mats = useCanMaterials();
  const geo = useMemo(canGeometry, []);
  const ref = useRef();
  useEffect(() => { desk.canMeshes = ref.current?.children; }, []);
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={mats[0]} position={at(SPOTS.cans)} rotation={[0, 2.2, 0]} castShadow receiveShadow />
      <mesh geometry={geo} material={mats[1]} position={[SPOTS.cans[0] + 0.075, DESK.top, SPOTS.cans[2] - 0.04]} rotation={[0, 0.6, 0]} castShadow receiveShadow />
    </group>
  );
}

export default function Props() {
  return (
    <group>
      <Mug />
      <Cans />
      <Notebook />
      <Notepad />
      <Sticky />
      <Rolodex />
      <Headphones />
      <Mouse />
      <Duck />
      <Stationery />
    </group>
  );
}
