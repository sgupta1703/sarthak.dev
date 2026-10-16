import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { Group, Path, Shape, ExtrudeGeometry } from 'three';
import { ROOM, SPOTS } from '../config';
import { box, cyl, lathe, mergeByMaterial, part, rbox } from './geometry';
import { metal, solid, wood, plastic } from '../materials/library';
import SubjuGator from './SubjuGator';

const SHELF_W = 0.98;
const SHELF_D = 0.2;

/* A film reel: two pierced aluminium flanges with film wound between. */
function reelFlange() {
  const s = new Shape();
  s.absarc(0, 0, 0.062, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const hole = new Path();
    hole.absarc(Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0.015, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  const hub = new Path();
  hub.absarc(0, 0, 0.007, 0, Math.PI * 2, true);
  s.holes.push(hub);
  return new ExtrudeGeometry(s, { depth: 0.0015, bevelEnabled: false, curveSegments: 18 });
}

function buildShelf() {
  const g = new Group();
  const [x, y, z] = SPOTS.shelf;
  part(g, rbox(SHELF_W, 0.026, SHELF_D, 0.004, 2), wood({ light: '#6b4a30', dark: '#2a190e', axis: 'x', rings: 30 }), [x, y - 0.013, z]).castShadow = true;
  const bracket = metal({ color: '#1b1d20', roughness: 0.45 });
  for (const bx of [x - SHELF_W / 2 + 0.12, x + SHELF_W / 2 - 0.12]) {
    part(g, box(0.012, 0.003, SHELF_D - 0.02), bracket, [bx, y - 0.0275, z]);
    part(g, box(0.012, 0.12, 0.003), bracket, [bx, y - 0.088, ROOM.back + 0.0015]);
    part(g, box(0.006, 0.15, 0.003), bracket, [bx, y - 0.074, z - 0.03], [-0.92, 0, 0]);
  }
  // Trophy: a small cup on a dark plinth.
  const [tx, , tz] = SPOTS.trophy;
  const gold = metal({ color: '#d4a640', roughness: 0.22, axis: 'y', streak: 300 });
  part(g, rbox(0.06, 0.03, 0.05, 0.004, 2), solid('#111214', 0.35, 0.1), [tx, y + 0.015, tz]);
  part(g, lathe([[0.012, 0], [0.012, 0.004], [0.004, 0.012], [0.004, 0.04], [0.012, 0.05], [0.026, 0.06], [0.034, 0.08], [0.036, 0.1], [0.033, 0.1], [0.031, 0.082], [0.022, 0.064], [0, 0.058]], 36), gold, [tx, y + 0.03, tz]).castShadow = true;
  part(g, cyl(0.002, 0.002, 0.03, 8), gold, [tx + 0.034, y + 0.115 - 0.03, tz], [0, 0, 0.6]);
  part(g, cyl(0.002, 0.002, 0.03, 8), gold, [tx - 0.034, y + 0.115 - 0.03, tz], [0, 0, -0.6]);
  // Film reel standing on edge, leaning on the wall.
  const [fx0, , fz] = SPOTS.filmreel;
  const alu = metal({ color: '#a9adb2', roughness: 0.3, axis: 'x' });
  const flange = reelFlange();
  const lean = [0.12, 0, 0];
  part(g, flange, alu, [fx0, y + 0.064, fz - 0.012], lean);
  part(g, flange, alu, [fx0, y + 0.064, fz + 0.012], lean);
  part(g, cyl(0.048, 0.048, 0.022, 40), solid('#16120f', 0.45, 0.1), [fx0, y + 0.064, fz + 0.0007], [Math.PI / 2 + 0.12, 0, 0]);
  // Decorative books, upright, at the right end.
  const books = [['#2f4a63', 0.032, 0.17], ['#6b2f2a', 0.026, 0.155], ['#c9b48a', 0.022, 0.16]];
  let bx = x + SHELF_W / 2 - 0.19;
  for (const [c, w, h] of books) {
    part(g, rbox(w, h, 0.12, 0.002, 1), plastic({ color: c, roughness: 0.75 }), [bx, y + h / 2, z + 0.01], [0, 0, bx > x + 0.3 ? -0.08 : 0]).castShadow = true;
    bx += w + 0.003;
  }
  // The sub's display stand.
  const [sx, , sz] = SPOTS.sub;
  part(g, rbox(0.12, 0.012, 0.06, 0.003, 2), solid('#0d0e10', 0.25, 0.1), [sx, y + 0.006, sz]);
  for (const ox of [-0.045, 0.045]) part(g, cyl(0.003, 0.003, 0.05, 8), alu, [sx + ox, y + 0.037, sz]);
  return mergeByMaterial(g);
}

function Succulent() {
  const { scene } = useGLTF('/3d/models/succulent.glb', false, true);
  const model = useMemo(() => {
    const m = scene.clone(true);
    m.traverse((o) => {
      if (o.name?.includes('ground')) o.visible = false;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    return m;
  }, [scene]);
  const [x, y, z] = SPOTS.shelf;
  return <primitive object={model} position={[x + SHELF_W / 2 - 0.06, y, z + 0.02]} scale={0.5} />;
}

export default function Shelf() {
  const shelf = useMemo(buildShelf, []);
  const [sx, sy, sz] = SPOTS.sub;
  return (
    <group>
      <primitive object={shelf} />
      <SubjuGator position={[sx, sy + 0.115, sz]} rotation={[0, 0.25, 0]} scale={0.95} />
      <Succulent />
    </group>
  );
}
