import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { CanvasTexture, DoubleSide, Group, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DESK, ROOM, SPOTS } from '../config';
import { box, crumpledPaper, cyl, lathe, mergeByMaterial, part, rbox, sphere, torus, tube } from './geometry';
import { fabric, glass, liveGlow, metal, paper, plastic, solid } from '../materials/library';
import { procedural } from '../materials/procedural';
import { accentColor } from '../theme';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

/* ─── Task chair, pushed back and turned a little ────────────────────────── */
function buildChair() {
  const g = new Group();
  const black = plastic({ color: '#141517', roughness: 0.5 });
  const chrome = metal({ color: '#c4c8cc', roughness: 0.18, axis: 'y' });
  const cloth = fabric({ color: '#2a2e35', weave: 1100, plane: 'xz' });
  const clothBack = fabric({ color: '#2a2e35', weave: 1100, plane: 'xy' });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = part(g, box(0.3, 0.03, 0.045), black, [Math.cos(a) * 0.15, 0.075, Math.sin(a) * 0.15], [0, -a, 0.12]);
    leg.castShadow = true;
    part(g, sphere(0.025, 14, 10), black, [Math.cos(a) * 0.3, 0.028, Math.sin(a) * 0.3]);
  }
  part(g, cyl(0.03, 0.035, 0.18, 20), black, [0, 0.16, 0]);
  part(g, cyl(0.022, 0.022, 0.2, 20), chrome, [0, 0.33, 0]);
  part(g, box(0.2, 0.05, 0.22), black, [0, 0.44, 0]);
  part(g, rbox(0.52, 0.085, 0.5, 0.035, 4), cloth, [0, 0.5, 0]).castShadow = true;
  part(g, box(0.06, 0.32, 0.03), black, [0, 0.62, -0.27], [-0.12, 0, 0]);
  part(g, rbox(0.48, 0.58, 0.075, 0.035, 4), clothBack, [0, 0.95, -0.3], [-0.12, 0, 0]).castShadow = true;
  for (const x of [-0.27, 0.27]) {
    part(g, box(0.03, 0.2, 0.03), black, [x, 0.6, -0.02]);
    part(g, rbox(0.07, 0.03, 0.26, 0.012, 2), black, [x, 0.71, 0.02]).castShadow = true;
  }
  return mergeByMaterial(g);
}

/* ─── PC tower with a glass side and spinning fans ───────────────────────── */
function buildPc(accent) {
  const g = new Group();
  const W = 0.21;
  const H = 0.46;
  const D = 0.44;
  const shell = metal({ color: '#17181b', roughness: 0.48, axis: 'z', streak: 500 });
  const inner = solid('#0b0c0e', 0.8);
  part(g, box(W, 0.012, D), shell, [0, H - 0.006, 0]).castShadow = true;
  part(g, box(W, 0.012, D), shell, [0, 0.03, 0]);
  part(g, box(0.006, H, D), shell, [W / 2 - 0.003, H / 2, 0]).castShadow = true;
  part(g, box(W, H, 0.006), shell, [0, H / 2, -D / 2 + 0.003]);
  part(g, box(W, H - 0.02, 0.012), procedural(new MeshStandardMaterial({ color: '#141518', roughness: 0.6, side: DoubleSide, alphaTest: 0.5 }), {
    key: 'mesh-front',
    pattern: 'vec2 mp = vDkPos.xy * 380.0; float hole = step(0.32, length(fract(mp) - 0.5));',
    color: 'diffuseColor.a = hole;',
  }), [0, H / 2 + 0.01, D / 2 - 0.006]);
  for (const x of [-0.06, 0.06]) part(g, cyl(0.012, 0.014, 0.024, 12), solid('#0c0d0f', 0.7), [x, 0.012, 0.15]);
  for (const x of [-0.06, 0.06]) part(g, cyl(0.012, 0.014, 0.024, 12), solid('#0c0d0f', 0.7), [x, 0.012, -0.15]);
  // Inside: motherboard, PSU shroud, GPU, cooler, RAM.
  part(g, box(0.004, H - 0.08, D - 0.08), inner, [W / 2 - 0.009, H / 2 + 0.02, -0.01]);
  part(g, box(W - 0.02, 0.09, D - 0.02), solid('#121316', 0.55, 0.2), [0, 0.081, 0]);
  part(g, rbox(0.12, 0.045, 0.3, 0.006, 2), metal({ color: '#2c2f34', roughness: 0.4 }), [0.03, 0.2, -0.02]);
  part(g, box(0.07, 0.11, 0.06), metal({ color: '#9fa4aa', roughness: 0.3, axis: 'y' }), [0.04, 0.34, -0.06]);
  for (let i = 0; i < 4; i++) part(g, box(0.006, 0.04, 0.13), solid('#1b1d21', 0.4, 0.4), [0.065, 0.33, 0.07 + i * 0.012 - 0.018]);
  const ram = liveGlow(`#${accent.getHexString()}`, 2.4);
  for (let i = 0; i < 4; i++) part(g, box(0.0062, 0.004, 0.13), ram, [0.065, 0.352, 0.07 + i * 0.012 - 0.018]).userData.keep = true;
  part(g, box(0.004, 0.006, 0.28), ram, [-0.019, 0.2, -0.02]).userData.keep = true;
  // Glass side panel facing the desk.
  part(g, box(0.003, H - 0.03, D - 0.02), glass({ color: '#8fa2b8', opacity: 0.16 }), [-W / 2 + 0.0015, H / 2 + 0.008, 0]).userData.keep = true;
  // Front fan frames and glowing rings.
  const ring = liveGlow(`#${accent.getHexString()}`, 3);
  for (let i = 0; i < 3; i++) {
    const y = 0.17 + i * 0.125;
    part(g, box(0.12, 0.12, 0.025), inner, [0, y, D / 2 - 0.03]);
    part(g, torus(0.054, 0.0025, 8, 40), ring, [0, y, D / 2 - 0.018]).userData.keep = true;
  }
  const body = mergeByMaterial(g);
  body.traverse((o) => { if (o.isMesh && o.material.transparent) o.renderOrder = 2; });
  // One rotor shape (seven curved blades), instanced at the three fans.
  const blade = box(0.044, 0.0015, 0.016).translate(0.026, 0, 0);
  const blades = Array.from({ length: 7 }, (_, i) => blade.clone().rotateX(0.35).rotateZ((i / 7) * Math.PI * 2));
  const rotors = new InstancedMesh(mergeGeometries(blades), solid('#1d1f23', 0.6), 3);
  return { body, rotors, rings: [ram, ring], W, H, D };
}

/* ─── Wall clock showing the visitor's own time ──────────────────────────── */
function clockFace() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const paint = () => {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e9e5dc';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    for (let i = 0; i < 60; i++) {
      ctx.save();
      ctx.rotate((i / 60) * Math.PI * 2);
      ctx.fillStyle = '#25262b';
      if (i % 5 === 0) ctx.fillRect(-4, -236, 8, 34); else ctx.fillRect(-1.5, -236, 3, 14);
      ctx.restore();
    }
    ctx.fillStyle = '#25262b';
    ctx.font = '600 44px Geist, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      ctx.fillText(String(h), Math.sin(a) * 165, -Math.cos(a) * 165);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  paint();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  document.fonts?.ready.then(() => { paint(); tex.needsUpdate = true; });
  return tex;
}

function Clock() {
  const hour = useRef();
  const minute = useRef();
  const second = useRef();
  const { body, face } = useMemo(() => {
    const g = new Group();
    part(g, lathe([[0, -0.012], [0.135, -0.012], [0.142, -0.006], [0.142, 0.016], [0.13, 0.02], [0.128, 0.004], [0, 0.004]], 64), plastic({ color: '#1a1b1e', roughness: 0.4 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
    const face = new MeshStandardMaterial({ map: clockFace(), roughness: 0.6 });
    return { body: mergeByMaterial(g), face };
  }, []);
  useFrame(() => {
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000;
    const m = now.getMinutes() + s / 60;
    const h = (now.getHours() % 12) + m / 60;
    hour.current.rotation.z = -(h / 12) * Math.PI * 2;
    minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    second.current.rotation.z = -(Math.floor(s) / 60) * Math.PI * 2;
  });
  const hand = (len, w, color) => (
    <mesh position={[0, len / 2 - 0.012, 0]} castShadow>
      <boxGeometry args={[w, len, 0.002]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
  const [x, y] = SPOTS.clock;
  return (
    <group position={[x, y, ROOM.back + 0.022]}>
      <primitive object={body} />
      <mesh material={face} position={[0, 0, -0.008]}>
        <circleGeometry args={[0.128, 64]} />
      </mesh>
      <group ref={hour} position={[0, 0, -0.004]}>{hand(0.075, 0.008, '#1d1e22')}</group>
      <group ref={minute} position={[0, 0, -0.002]}>{hand(0.108, 0.005, '#1d1e22')}</group>
      <group ref={second} position={[0, 0, 0]}>{hand(0.115, 0.0018, '#c0392b')}</group>
    </group>
  );
}

/* ─── Bin with paper balls ───────────────────────────────────────────────── */
function buildBin() {
  const g = new Group();
  const perforated = procedural(new MeshStandardMaterial({ color: '#3a3e45', roughness: 0.42, metalness: 0.7, side: DoubleSide, alphaTest: 0.5 }), {
    key: 'bin',
    pattern: 'float ang = atan(vDkPos.z, vDkPos.x); vec2 bp = vec2(ang * 9.0, vDkPos.y * 120.0); float bh = step(0.3, length(fract(bp) - 0.5)); float rim = step(0.26, vDkPos.y) + step(vDkPos.y, 0.03);',
    color: 'diffuseColor.a = max(bh, rim);',
  });
  part(g, lathe([[0.1, 0], [0.128, 0.29], [0.13, 0.295]], 48).translate(0, 0, 0), perforated);
  part(g, cyl(0.1, 0.1, 0.006, 40), metal({ color: '#3a3e45', roughness: 0.45 }), [0, 0.003, 0]);
  part(g, torus(0.129, 0.004, 8, 48), metal({ color: '#4a4f57', roughness: 0.35 }), [0, 0.293, 0], [Math.PI / 2, 0, 0]);
  const crumple = paper({ color: '#ece6d8' });
  part(g, crumpledPaper(0.035, 1), crumple, [0.02, 0.05, 0.01]);
  part(g, crumpledPaper(0.03, 2), crumple, [-0.03, 0.045, -0.02]);
  return mergeByMaterial(g);
}

function Plant() {
  const { scene } = useGLTF('/3d/models/plant.glb', false, true);
  const model = useMemo(() => {
    const m = scene.clone(true);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    return m;
  }, [scene]);
  return <primitive object={model} position={SPOTS.plant} rotation={[0, 1.2, 0]} scale={0.95} />;
}

/* ─── Cables: lamp, laptop charger, phone ────────────────────────────────── */
function buildCables() {
  const g = new Group();
  const black = plastic({ color: '#121315', roughness: 0.55 });
  const white = plastic({ color: '#d9d9d6', roughness: 0.45 });
  const top = DESK.top + 0.003;
  const behind = DESK.z0 - 0.02;
  // Lamp: from its base, across the back edge, down behind the desk.
  part(g, tube([[SPOTS.lamp[0] - 0.05, top, SPOTS.lamp[2] - 0.03], [SPOTS.lamp[0] - 0.08, top, DESK.z0 + 0.02], [SPOTS.lamp[0] - 0.1, top - 0.01, behind], [SPOTS.lamp[0] - 0.12, 0.35, behind - 0.01], [SPOTS.lamp[0] - 0.05, 0.02, behind - 0.03]], 0.003, 36, 6), black);
  // Laptop charger, white.
  part(g, tube([[SPOTS.laptop[0] + 0.1, top, SPOTS.laptop[2] - 0.11], [SPOTS.laptop[0] + 0.15, top, SPOTS.laptop[2] - 0.2], [SPOTS.laptop[0] + 0.16, top, DESK.z0 + 0.005], [SPOTS.laptop[0] + 0.165, top - 0.03, behind], [SPOTS.laptop[0] + 0.17, 0.4, behind], [SPOTS.laptop[0] + 0.12, 0.02, behind - 0.005]], 0.0028, 40, 6), white);
  // Phone cable, sagging off the back edge after crossing the desk.
  part(g, tube([[SPOTS.phone[0] - 0.02, top, SPOTS.phone[2] - 0.075], [SPOTS.phone[0] - 0.03, top, SPOTS.phone[2] - 0.13], [SPOTS.phone[0] + 0.02, top, -0.06], [0.42, top, -0.2], [0.44, top, DESK.z0 + 0.01], [0.45, top - 0.04, behind], [0.4, 0.3, behind - 0.02], [0.3, 0.03, -0.34]], 0.0022, 60, 6), white);
  return mergeByMaterial(g);
}

export default function Furniture() {
  const accent = useMemo(accentColor, []);
  const chair = useMemo(buildChair, []);
  const bin = useMemo(buildBin, []);
  const cables = useMemo(buildCables, []);
  const pc = useMemo(() => buildPc(accent), [accent]);
  const pcLight = useRef();
  const fan = useMemo(() => ({ o: new Object3D(), angle: 0 }), []);
  const missed = useMemo(() => crumpledPaper(0.032, 5), []);

  useEffect(() => { desk.pc = pc; }, [pc]);

  useFrame((state, dt) => {
    const party = useDesk.getState().party;
    fan.angle += dt * 9;
    for (let i = 0; i < 3; i++) {
      fan.o.position.set(0, 0.17 + i * 0.125, pc.D / 2 - 0.032);
      fan.o.rotation.set(0, 0, fan.angle + i);
      fan.o.updateMatrix();
      pc.rotors.setMatrixAt(i, fan.o.matrix);
    }
    pc.rotors.instanceMatrix.needsUpdate = true;
    const t = state.clock.elapsedTime;
    for (const m of pc.rings) {
      if (party) m.color.setHSL((t * 0.3) % 1, 0.9, 0.55).multiplyScalar(3);
      else m.color.copy(accent).multiplyScalar(2.6);
    }
    if (pcLight.current) {
      pcLight.current.color.copy(pc.rings[0].color).multiplyScalar(0.3);
      pcLight.current.intensity = 0.25 * (0.5 + 0.5 * fx.light);
    }
  });

  return (
    <group>
      <primitive object={chair} position={SPOTS.chair} rotation={[0, 2.05, 0]} />
      <group position={SPOTS.pc} rotation={[0, 0, 0]}>
        <primitive object={pc.body} />
        <primitive object={pc.rotors} />
        <pointLight ref={pcLight} position={[-0.02, 0.28, 0.05]} distance={0.9} decay={2} />
      </group>
      <primitive object={bin} position={SPOTS.bin} />
      <mesh geometry={missed} material={paper({ color: '#ece6d8' })} position={[SPOTS.bin[0] + 0.22, 0.03, SPOTS.bin[2] + 0.1]} castShadow />
      <primitive object={cables} />
      <Plant />
      <Clock />
    </group>
  );
}
