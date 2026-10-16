import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DESK, ROOM, SCREEN, SPOTS, WINDOW, COLORS } from '../config';
import { fx } from '../fx';
import Monitor from './Monitor';

/* Phase 1 gray box: the room's volumes in their final places, so the camera
   poses and the morph can be built and checked before any modeling. */
function Block({ position, size, color = '#2a2d33', rotation }) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}

function Lights() {
  const lamp = useRef();
  const moon = useRef();
  const fill = useRef();
  useFrame(() => {
    if (lamp.current) lamp.current.intensity = 6 * fx.light;
    if (moon.current) moon.current.intensity = 0.35 * fx.light;
    if (fill.current) fill.current.intensity = 0.25 * fx.light;
  });
  return (
    <>
      <spotLight ref={lamp} position={[-0.42, 1.24, -0.08]} angle={0.75} penumbra={0.8} distance={4} color={COLORS.lamp} castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} target-position={[-0.2, DESK.top, 0.05]} />
      <directionalLight ref={moon} position={[-4, 3, 0.6]} color={COLORS.moon} />
      <hemisphereLight ref={fill} args={['#1c2640', '#07080c']} />
    </>
  );
}

export default function Scene() {
  const deskW = DESK.x1 - DESK.x0;
  const deskD = DESK.z1 - DESK.z0;
  return (
    <group>
      <Lights />
      {/* Room shell */}
      <Block position={[0.65, -0.01, 1.3]} size={[4, 0.02, 3.6]} color="#1b1714" />
      <Block position={[0.65, ROOM.ceiling / 2, ROOM.back - 0.01]} size={[4, ROOM.ceiling, 0.02]} color="#252a33" />
      <Block position={[ROOM.left - 0.01, ROOM.ceiling / 2, 0.3]} size={[0.02, ROOM.ceiling, 3.6]} color="#232831" />
      <mesh position={[ROOM.left + 0.005, (WINDOW.y0 + WINDOW.y1) / 2, (WINDOW.z0 + WINDOW.z1) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[WINDOW.z1 - WINDOW.z0, WINDOW.y1 - WINDOW.y0]} />
        <meshBasicMaterial color="#1a2a4a" toneMapped={false} />
      </mesh>
      {/* Desk */}
      <Block position={[(DESK.x0 + DESK.x1) / 2, DESK.top - DESK.thickness / 2, (DESK.z0 + DESK.z1) / 2]} size={[deskW, DESK.thickness, deskD]} color="#5a4232" />
      <Block position={[DESK.x0 + 0.05, DESK.top / 2, (DESK.z0 + DESK.z1) / 2]} size={[0.05, DESK.top, deskD - 0.1]} color="#1d1f22" />
      <Block position={[DESK.x1 - 0.05, DESK.top / 2, (DESK.z0 + DESK.z1) / 2]} size={[0.05, DESK.top, deskD - 0.1]} color="#1d1f22" />
      {/* Monitor */}
      <Monitor>
        <Block position={[0, 0, -0.018]} size={[SCREEN.width + 0.02, SCREEN.height + 0.03, 0.03]} color="#101114" />
      </Monitor>
      <Block position={[SCREEN.center[0], DESK.top + 0.13, SCREEN.center[2] - 0.05]} size={[0.05, 0.26, 0.03]} color="#2c2e33" />
      <Block position={[SCREEN.center[0], DESK.top + 0.005, SCREEN.center[2] - 0.05]} size={[0.24, 0.01, 0.17]} color="#2c2e33" />
      {/* Stand-ins for the props */}
      <Block position={[SPOTS.keyboard[0], DESK.top + 0.015, SPOTS.keyboard[2]]} size={[0.36, 0.03, 0.13]} color="#3a3d44" />
      <Block position={[SPOTS.laptop[0], DESK.top + 0.01, SPOTS.laptop[2]]} size={[0.31, 0.02, 0.215]} rotation={[0, -0.42, 0]} color="#8a8d93" />
      <Block position={[SPOTS.phone[0], DESK.top + 0.004, SPOTS.phone[2]]} size={[0.072, 0.008, 0.152]} rotation={[0, 0.3, 0]} color="#111" />
      <Block position={[SPOTS.notebook[0], DESK.top + 0.008, SPOTS.notebook[2]]} size={[0.15, 0.016, 0.21]} color="#7b2f2a" />
      <Block position={[SPOTS.books[0], DESK.top + 0.06, SPOTS.books[2]]} size={[0.24, 0.12, 0.17]} color="#3b5168" />
      <Block position={[SPOTS.mug[0], DESK.top + 0.05, SPOTS.mug[2]]} size={[0.08, 0.1, 0.08]} color="#d8d2c4" />
      <Block position={[SPOTS.devboard[0], DESK.top + 0.01, SPOTS.devboard[2]]} size={[0.12, 0.02, 0.08]} color="#1f5a3a" />
      <Block position={[SPOTS.headphones[0], DESK.top + 0.14, SPOTS.headphones[2]]} size={[0.16, 0.28, 0.08]} color="#26282c" />
      <Block position={[SPOTS.shelf[0], SPOTS.shelf[1] - 0.015, SPOTS.shelf[2]]} size={[0.98, 0.03, 0.2]} color="#5a4232" />
      <Block position={[SPOTS.sub[0], SPOTS.sub[1] + 0.05, SPOTS.sub[2]]} size={[0.28, 0.1, 0.12]} color="#c9a227" />
      <Block position={[SPOTS.corkboard[0], SPOTS.corkboard[1], SPOTS.corkboard[2] + 0.01]} size={[0.66, 0.46, 0.02]} color="#a8814f" />
      <Block position={[SPOTS.pc[0], 0.23, SPOTS.pc[2]]} size={[0.22, 0.46, 0.45]} color="#18191c" />
      <Block position={[SPOTS.bin[0], 0.15, SPOTS.bin[2]]} size={[0.24, 0.3, 0.24]} color="#3a3d44" />
    </group>
  );
}
