import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { CanvasTexture, DoubleSide, Group, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DESK, ROOM, SPOTS } from '../config';
import { box, crumpledPaper, cyl, lathe, mergeByMaterial, part, rbox, torus } from './geometry';
import { glass, liveGlow, metal, paper, plastic, solid } from '../materials/library';
import { procedural } from '../materials/procedural';
import { accentColor } from '../theme';
import { fx } from '../fx';
import { desk, useDesk } from '../store';
import { placeOnSurface } from './placement';
import { clockFace } from './screens/clockFace';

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
      <mesh material={face} position={[0, 0, 0.0055]}>
        <circleGeometry args={[0.128, 64]} />
      </mesh>
      <group ref={hour} position={[0, 0, 0.008]}>{hand(0.075, 0.008, '#1d1e22')}</group>
      <group ref={minute} position={[0, 0, 0.0105]}>{hand(0.108, 0.005, '#1d1e22')}</group>
      <group ref={second} position={[0, 0, 0.013]}>{hand(0.115, 0.0018, '#c0392b')}</group>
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
    // Turned to its narrowest and sized to stand in the gap between the wall
    // and the desk, below the desktop, so it never reads as part of the desk.
    m.rotation.y = 2.36;
    m.scale.setScalar(0.66);
    placeOnSurface(m, SPOTS.plant, { left: ROOM.left, right: DESK.x0 - 0.03, back: ROOM.back });
    return m;
  }, [scene]);
  return <primitive object={model} name="plant-floor" />;
}

export default function Furniture() {
  const accent = useMemo(accentColor, []);
  const bin = useMemo(buildBin, []);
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
      <group position={SPOTS.pc} rotation={[0, 0, 0]}>
        <primitive object={pc.body} />
        <primitive object={pc.rotors} />
        <pointLight ref={pcLight} position={[-0.02, 0.28, 0.05]} distance={0.9} decay={2} />
      </group>
      <primitive object={bin} position={SPOTS.bin} />
      <mesh geometry={missed} material={paper({ color: '#ece6d8' })} position={[SPOTS.bin[0] + 0.22, 0.03, SPOTS.bin[2] + 0.1]} castShadow />
      <Plant />
      <Clock />
    </group>
  );
}
