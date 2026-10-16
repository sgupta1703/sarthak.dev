import { forwardRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, InstancedMesh, Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, lathe, mergeByMaterial, part, rbox, sphere } from './geometry';
import { glass, liveGlow, metal, plastic, solid } from '../materials/library';
import { useDesk } from '../store';

/* A stylized autonomous sub (after UF's SubjuGator, no markings): clear main
   hull with glowing electronics, a frame, battery pods, a camera dome, a
   small gripper, and eight ducted thrusters whose rotors spin. Faces +x. */
const THRUSTERS = [
  // Vertical thrusters on the top corners (axis y).
  [[0.085, 0.052, 0.062], 'y'], [[0.085, 0.052, -0.062], 'y'], [[-0.085, 0.052, 0.062], 'y'], [[-0.085, 0.052, -0.062], 'y'],
  // Vectored horizontal thrusters (axis z, turned 45°).
  [[0.11, -0.005, 0.07], 'h+'], [[0.11, -0.005, -0.07], 'h-'], [[-0.11, -0.005, 0.07], 'h-'], [[-0.11, -0.005, -0.07], 'h+'],
];

function axisRotation(axis) {
  if (axis === 'y') return [0, 0, 0];
  return [Math.PI / 2, 0, axis === 'h+' ? Math.PI / 4 : -Math.PI / 4];
}

function buildSub() {
  const g = new Group();
  const frame = metal({ color: '#7f8a96', roughness: 0.32, axis: 'x' });
  const dark = plastic({ color: '#121417', roughness: 0.45 });
  const duct = plastic({ color: '#c99a2e', roughness: 0.5 });
  const cap = solid('#0a0b0d', 0.3, 0.2);
  // Main hull: a clear tube with dark end caps and an electronics tray inside.
  const hull = part(g, cyl(0.032, 0.032, 0.17, 32), glass({ color: '#9fc4d8', opacity: 0.2 }), [0, 0, 0], [0, 0, Math.PI / 2]);
  hull.userData.keep = true;
  part(g, cyl(0.034, 0.034, 0.02, 32), cap, [0.093, 0, 0], [0, 0, Math.PI / 2]);
  part(g, cyl(0.034, 0.034, 0.02, 32), cap, [-0.093, 0, 0], [0, 0, Math.PI / 2]);
  part(g, box(0.15, 0.004, 0.04), solid('#1b4d3a', 0.6), [0, -0.006, 0]);
  const strip = part(g, box(0.13, 0.002, 0.004), liveGlow('#57e3ff', 2.4), [0, -0.002, 0.012]);
  strip.userData.keep = true;
  // Camera dome at the bow.
  part(g, sphere(0.016, 20, 12), glass({ color: '#9fd0ff', opacity: 0.35 }), [0.106, 0, 0]).userData.keep = true;
  part(g, cyl(0.006, 0.006, 0.006, 16), solid('#050506', 0.2), [0.108, 0, 0], [0, 0, Math.PI / 2]);
  // Frame rails and cross members.
  for (const y of [-0.045, 0.045]) for (const z of [-0.055, 0.055]) part(g, rbox(0.26, 0.007, 0.007, 0.002, 1), frame, [0, y, z]);
  for (const x of [-0.11, 0, 0.11]) for (const y of [-0.045, 0.045]) part(g, box(0.007, 0.007, 0.117), frame, [x, y, 0]);
  for (const x of [-0.11, 0.11]) for (const z of [-0.055, 0.055]) part(g, box(0.007, 0.097, 0.007), frame, [x, 0, z]);
  // Battery pods under the frame.
  for (const z of [-0.036, 0.036]) part(g, lathe([[0, -0.06], [0.014, -0.058], [0.016, -0.05], [0.016, 0.05], [0.014, 0.058], [0, 0.06]], 24), dark, [-0.01, -0.062, z], [0, 0, Math.PI / 2]);
  // Gripper.
  part(g, box(0.02, 0.012, 0.014), dark, [0.085, -0.06, 0]);
  for (const z of [-0.006, 0.006]) part(g, box(0.028, 0.003, 0.003), frame, [0.104, -0.068, z], [0, 0, -0.35]);
  // Thruster ducts and motor pods.
  for (const [p, axis] of THRUSTERS) {
    part(g, cyl(0.016, 0.016, 0.018, 24, true), duct, p, axisRotation(axis));
    part(g, cyl(0.005, 0.005, 0.022, 12), cap, p, axisRotation(axis));
  }
  const body = mergeByMaterial(g, { castShadow: true });
  body.traverse((o) => { if (o.isMesh && o.material.transparent) o.renderOrder = 1; });

  // One rotor shape (three blades), instanced at every thruster.
  const blade = box(0.013, 0.0008, 0.0035);
  const blades = [0, 1, 2].map((i) => blade.clone().translate(0.0075, 0, 0).rotateY((i * Math.PI * 2) / 3).rotateX(0.25));
  const rotors = new InstancedMesh(mergeGeometries(blades), solid('#2a2c30', 0.4, 0.2), THRUSTERS.length);
  rotors.castShadow = true;
  return { body, rotors };
}

const o = new Object3D();

const SubjuGator = forwardRef(function SubjuGator(props, ref) {
  const { body, rotors } = useMemo(buildSub, []);
  const spin = useMemo(() => ({ angle: 0, speed: 0 }), []);
  useFrame((_, dt) => {
    const s = useDesk.getState();
    // Thrusters idle slowly; inspecting or pinging the sub spins them up.
    const target = s.subSpin ? 38 : s.inspect ? 18 : 0.6;
    spin.speed += (target - spin.speed) * Math.min(1, dt * 1.8);
    spin.angle += spin.speed * dt;
    THRUSTERS.forEach(([p, axis], i) => {
      o.position.set(...p);
      o.rotation.set(...axisRotation(axis));
      o.rotateY(spin.angle * (i % 2 ? 1 : -1));
      o.updateMatrix();
      rotors.setMatrixAt(i, o.matrix);
    });
    rotors.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={ref} {...props}>
      <primitive object={body} />
      <primitive object={rotors} />
    </group>
  );
});

export default SubjuGator;
