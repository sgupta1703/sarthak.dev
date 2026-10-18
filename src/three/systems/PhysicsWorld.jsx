import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ConvexHullCollider, CuboidCollider, CylinderCollider, Physics, RigidBody, useBeforePhysicsStep, useRapier } from '@react-three/rapier';
import { Euler, Matrix4, Plane, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { DESK, ROOM, SCREEN, SPOTS } from '../config';
import { crumpledPaper } from '../scene/geometry';
import { paper as paperMaterial } from '../materials/library';
import { desk, useDesk } from '../store';

/* Rapier, loaded on the first touch of a toy. Fixed colliders stand in for
   the room and the furniture; toys are dynamic; a grabbed toy is pulled
   toward the pointer on a plane above the desk and thrown with the
   pointer's velocity on release. The world pauses when everything sleeps. */

const MAX_THROW = 4.5;
const MAX_PULL = 3;
const LIFT = 0.16;

function Fixed() {
  const top = DESK.top;
  const cx = (DESK.x0 + DESK.x1) / 2;
  const cz = (DESK.z0 + DESK.z1) / 2;
  const hw = (DESK.x1 - DESK.x0) / 2;
  const hd = (DESK.z1 - DESK.z0) / 2;
  const box = (p, h, r) => <CuboidCollider position={p} args={h} rotation={r} />;
  return (
    <RigidBody type="fixed" colliders={false} friction={0.7} restitution={0.15}>
      {/* Room: floor, walls, and invisible bounds where the room opens out. */}
      {box([0.6, -0.05, 1.3], [3, 0.05, 3])}
      {box([0.6, 1.3, ROOM.back - 0.05], [3, 1.3, 0.05])}
      {box([ROOM.left - 0.05, 1.3, 1.3], [0.05, 1.3, 3])}
      {box([ROOM.right + 0.05, 1.3, 1.3], [0.05, 1.3, 3])}
      {box([0.6, 1.3, ROOM.front + 0.05], [3, 1.3, 0.05])}
      {box([0.6, ROOM.ceiling + 0.05, 1.3], [3, 0.05, 3])}
      {/* Desk top and legs. */}
      {box([cx, top - DESK.thickness / 2, cz], [hw, DESK.thickness / 2, hd])}
      {box([DESK.x0 + 0.06, top / 2, cz], [0.03, top / 2, hd - 0.03])}
      {box([DESK.x1 - 0.06, top / 2, cz], [0.03, top / 2, hd - 0.03])}
      {/* Monitor panel, neck and foot. */}
      {box([SCREEN.center[0], SCREEN.center[1], SCREEN.center[2] - 0.02], [SCREEN.width / 2 + 0.01, SCREEN.height / 2 + 0.016, 0.03])}
      {box([SCREEN.center[0], top + 0.17, SCREEN.center[2] - 0.074], [0.033, 0.17, 0.01])}
      {box([SCREEN.center[0], top + 0.006, SCREEN.center[2] - 0.05], [0.13, 0.006, 0.095])}
      {/* Keyboard, laptop (base and lid), phone, notebook, notepad, books, rolodex. */}
      {box([SPOTS.keyboard[0], top + 0.012, SPOTS.keyboard[2]], [0.17, 0.014, 0.068], [0.035, 0, 0])}
      {box([SPOTS.laptop[0], top + 0.006, SPOTS.laptop[2]], [0.156, 0.006, 0.109], [0, -0.42, 0])}
      {box([SPOTS.laptop[0] - Math.sin(-0.42) * 0.13, top + 0.1, SPOTS.laptop[2] - Math.cos(-0.42) * 0.13], [0.156, 0.1, 0.006], [-0.29, -0.42, 0])}
      {box([SPOTS.phone[0], top + 0.004, SPOTS.phone[2]], [0.036, 0.004, 0.076], [0, 0.3, 0])}
      {box([SPOTS.notebook[0], top + 0.0085, SPOTS.notebook[2]], [0.075, 0.0085, 0.105], [0, -0.16, 0])}
      {box([SPOTS.notepad[0], top + 0.004, SPOTS.notepad[2]], [0.065, 0.004, 0.095], [0, 0.22, 0])}
      {box([SPOTS.books[0], top + 0.08, SPOTS.books[2]], [0.12, 0.08, 0.085])}
      {box([SPOTS.rolodex[0], top + 0.04, SPOTS.rolodex[2]], [0.06, 0.04, 0.04], [0, 0.45, 0])}
      {box([SPOTS.devboard[0], top + 0.008, SPOTS.devboard[2]], [0.07, 0.008, 0.05], [0, 0.35, 0])}
      {box([SPOTS.headphones[0], SPOTS.headphones[1] - 0.12, SPOTS.headphones[2]], [0.11, 0.11, 0.035])}
      {/* The desk clock under the monitor. */}
      {box([SPOTS.deskClock[0], top + 0.025, SPOTS.deskClock[2]], [0.057, 0.025, 0.018])}
      <CylinderCollider position={[SPOTS.mug[0], top + 0.048, SPOTS.mug[2]]} args={[0.048, 0.043]} />
      <CylinderCollider position={[SPOTS.pencils[0], top + 0.045, SPOTS.pencils[2]]} args={[0.045, 0.035]} />
      <CylinderCollider position={[SPOTS.lamp[0], top + 0.012, SPOTS.lamp[2]]} args={[0.012, 0.08]} />
      {/* The shelf, in case anything gets thrown that high. */}
      {box([SPOTS.shelf[0], SPOTS.shelf[1] - 0.013, SPOTS.shelf[2]], [0.49, 0.013, 0.1])}
    </RigidBody>
  );
}

/* The bin: a ring of thin walls and a floor, with a sensor inside that
   counts paper that lands in it. */
function Bin() {
  const [x, , z] = SPOTS.bin;
  const walls = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return { p: [x + Math.cos(a) * 0.118, 0.15, z + Math.sin(a) * 0.118], r: [0, -a, 0] };
  }), [x, z]);
  return (
    <RigidBody type="fixed" colliders={false} restitution={0.1}>
      {walls.map((w, i) => <CuboidCollider key={i} position={w.p} rotation={w.r} args={[0.004, 0.15, 0.04]} />)}
      <CylinderCollider position={[x, 0.005, z]} args={[0.005, 0.1]} />
      <CylinderCollider sensor position={[x, 0.12, z]} args={[0.09, 0.09]}
        onIntersectionEnter={({ other }) => {
          const data = other.rigidBodyObject?.userData;
          if (!data?.paper || data.scored) return;
          data.scored = true;
          const n = useDesk.getState().bump('baskets');
          desk.sfx?.swish();
          desk.hint?.(`Nothing but net · ${Math.min(n, 3)}/3`);
          if (n >= 3) desk.achieve?.('net');
        }} />
    </RigidBody>
  );
}

/* Convex hull points for a toy, in its own space. The downloaded models are
   quantized (Int16 positions), so read through fromBufferAttribute, which
   de-normalizes, instead of handing Rapier the raw array. */
function hullPoints(object) {
  object.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(object.matrixWorld).invert();
  const m = new Matrix4();
  const v = new Vector3();
  const points = [];
  object.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    m.multiplyMatrices(inverse, o.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / 320));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      points.push(v.x, v.y, v.z);
    }
  });
  return new Float32Array(points);
}

function Toy({ toy, bodies }) {
  const isCan = toy.sound === 'can';
  const points = useMemo(() => isCan ? null : hullPoints(toy.object), [isCan, toy.object]);
  // Loading Rapier for a pen or a sheet of paper must not disturb the other
  // props. Contacts and an explicit grab wake individual bodies normally.
  useEffect(() => { bodies.current.get(toy.id)?.sleep(); }, [bodies, toy.id]);
  return (
    <RigidBody
      ref={(api) => { if (api) bodies.current.set(toy.id, api); else bodies.current.delete(toy.id); }}
      position={toy.rest.position}
      rotation={toy.rest.rotation}
      colliders={false}
      mass={toy.mass}
      friction={0.6}
      restitution={isCan ? 0.08 : 0.35}
      linearDamping={isCan ? 0.45 : 0.15}
      angularDamping={isCan ? 1.3 : 0.4}
      additionalSolverIterations={isCan ? 4 : 0}
      ccd
      userData={{ toy: toy.id }}
      onCollisionEnter={() => {
        const api = bodies.current.get(toy.id);
        if (!api) return;
        const v = api.linvel();
        const speed = Math.hypot(v.x, v.y, v.z);
        if (speed > 0.25) desk.sfx?.impact(toy.sound, speed);
      }}
    >
      <group
        onPointerDown={(e) => { e.stopPropagation(); desk.physics?.grab(toy.id, { x: e.clientX, y: e.clientY, t: performance.now() }); }}
        onPointerOver={() => { document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      >
        <primitive object={toy.object} />
      </group>
      {/* A flat cylinder rests cleanly; a sampled hull rocks on tiny facets. */}
      {isCan
        ? <CylinderCollider args={[0.06125, 0.032]} position={[0, 0.06125, 0]} mass={toy.mass} friction={0.8} restitution={0.08} />
        : <ConvexHullCollider args={[points]} mass={toy.mass} />}
    </RigidBody>
  );
}

function Paper({ paper, bodies }) {
  const geometry = useMemo(() => crumpledPaper(0.026, paper.seed), [paper.seed]);
  return (
    <RigidBody
      ref={(api) => { if (api) bodies.current.set(paper.id, api); else bodies.current.delete(paper.id); }}
      position={paper.position}
      linearVelocity={paper.velocity}
      colliders="hull"
      mass={0.006}
      restitution={0.12}
      friction={0.9}
      linearDamping={0.6}
      angularDamping={4}
      ccd
      userData={{ paper: true, toy: paper.id }}
      onCollisionEnter={() => {
        const api = bodies.current.get(paper.id);
        const v = api?.linvel();
        if (v && Math.hypot(v.x, v.y, v.z) > 0.5) desk.sfx?.impact('paper', Math.hypot(v.x, v.y, v.z));
      }}
    >
      <mesh name="paper-ball" geometry={geometry} material={paperMaterial({ color: '#ece6d8' })} castShadow
        onPointerDown={(e) => { e.stopPropagation(); desk.physics?.grab(paper.id, { x: e.clientX, y: e.clientY, t: performance.now() }); }} />
    </RigidBody>
  );
}

/* Pulls the grabbed body toward the pointer each step; throws on release. */
function Grabber({ bodies, wake }) {
  const { camera, gl } = useThree();
  const grab = useRef(null);
  const ray = useMemo(() => new Raycaster(), []);
  const ndc = useMemo(() => new Vector2(), []);
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), -(DESK.top + LIFT)), []);
  const hit = useMemo(() => new Vector3(), []);

  const aim = (x, y) => {
    const r = gl.domElement.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    // Keep it over the room.
    hit.x = Math.min(ROOM.right - 0.2, Math.max(ROOM.left + 0.15, hit.x));
    hit.z = Math.min(1.6, Math.max(ROOM.back + 0.12, hit.z));
    return hit.clone();
  };

  useEffect(() => {
    desk.physics.grab = (id, at) => {
      const body = bodies.current.get(id);
      if (!body) return;
      wake();
      body.wakeUp();
      const target = aim(at.x, at.y);
      grab.current = { id, body, target: target || new Vector3().copy(body.translation()), trail: [], start: at, moved: false };
      if (desk.controls) desk.controls.enabled = false;
      document.body.style.cursor = 'grabbing';
    };
    const move = (e) => {
      const g = grab.current;
      if (!g) return;
      if (Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) > 5) g.moved = true;
      const t = aim(e.clientX, e.clientY);
      if (!t) return;
      g.target.copy(t);
      g.trail.push({ p: t.clone(), t: performance.now() });
      if (g.trail.length > 8) g.trail.shift();
    };
    const up = () => {
      const g = grab.current;
      if (!g) return;
      grab.current = null;
      document.body.style.cursor = '';
      if (useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true;
      // A click without a drag: squeak the duck or give the toy a nudge.
      if (!g.moved && performance.now() - g.start.t < 350) {
        if (g.id === 'duck') desk.toys?.squeak('duck');
        g.body.applyImpulse({ x: 0, y: g.id === 'duck' ? 0.05 : 0.02, z: 0 }, true);
        return;
      }
      // Throw with the pointer's recent velocity.
      const a = g.trail[0];
      const b = g.trail[g.trail.length - 1];
      if (a && b && b.t > a.t) {
        const v = b.p.clone().sub(a.p).multiplyScalar(1000 / (b.t - a.t));
        if (v.length() > MAX_THROW) v.setLength(MAX_THROW);
        g.body.setLinvel({ x: v.x, y: Math.max(v.y, 0) + v.length() * 0.18, z: v.z }, true);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  useBeforePhysicsStep(() => {
    const g = grab.current;
    if (!g) return;
    const p = g.body.translation();
    const v = new Vector3(g.target.x - p.x, g.target.y - p.y, g.target.z - p.z).multiplyScalar(14);
    if (v.length() > MAX_PULL) v.setLength(MAX_PULL);
    g.body.setLinvel(v, true);
    const w = g.body.angvel();
    g.body.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true);
  });

  return null;
}

/* Hands out Rapier's per-body records, whose `object` is the group it moves. */
function BodyStates({ into }) {
  into.current = useRapier().rigidBodyStates;
  return null;
}

/* Sleeps the whole world when nothing moves and nothing is held. */
function Sleeper({ setPaused }) {
  const { world } = useRapier();
  const last = useRef(0);
  useFrame(() => {
    const now = performance.now();
    if (now - last.current < 500) return;
    last.current = now;
    let awake = false;
    world.bodies.forEach((b) => { if (b.isDynamic() && !b.isSleeping()) awake = true; });
    if (!awake) setPaused(true);
  });
  return null;
}

export default function PhysicsWorld({ toys }) {
  const bodies = useRef(new Map());
  const states = useRef(null);
  const [papers, setPapers] = useState([]);
  const [paused, setPaused] = useState(false);
  const wake = () => setPaused(false);

  useEffect(() => {
    desk.physics.tidy = () => {
      for (const t of toys) {
        const b = bodies.current.get(t.id);
        if (!b) continue;
        const [x, y, z] = t.rest.position;
        b.setTranslation({ x, y: y + 0.001, z }, true);
        const q = new Quaternion().setFromEuler(new Euler(...t.rest.rotation));
        b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        // Asleep until touched: settled toys shouldn't drop and rock. Rapier
        // doesn't move a sleeping body's mesh, so put the mesh home as well,
        // or a thrown toy would stay where it landed.
        b.sleep();
        const s = states.current?.get(b.handle);
        if (s) {
          new Matrix4().compose(new Vector3(x, y + 0.001, z), q, s.scale).premultiply(s.invertedWorldMatrix)
            .decompose(s.object.position, s.object.quaternion, new Vector3());
        }
      }
      setPapers([]);
      wake();
    };
    // Tear a sheet off the legal pad and crumple it.
    desk.physics.tear = () => {
      const [x, , z] = SPOTS.notepad;
      // The pad sits near the front edge: pop the ball up and back over the
      // desk, never toward the edge, so it lands and stays on the desk.
      setPapers((list) => [...list.slice(-7), {
        id: `paper-${Date.now()}`, seed: Math.random() * 10,
        position: [x + 0.02, DESK.top + 0.05, z - 0.06], velocity: [(Math.random() - 0.5) * 0.12, 0.55, -0.32],
      }]);
      desk.sfx?.crumple();
      wake();
    };
    // Physics just loaded because of a press on a toy: honour it now.
    const pending = desk.toys?.pending;
    if (pending) {
      desk.toys.pending = null;
      setTimeout(() => {
        if (pending.paper) desk.physics.tear();
        else if (!pending.released) desk.physics.grab?.(pending.id, pending);
      }, 0);
    }
  }, [toys]);

  return (
    <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} paused={paused} interpolate>
      <Fixed />
      <Bin />
      {toys.map((t) => <Toy key={t.id} toy={t} bodies={bodies} />)}
      {papers.map((p) => <Paper key={p.id} paper={p} bodies={bodies} />)}
      <Grabber bodies={bodies} wake={wake} />
      <BodyStates into={states} />
      {!paused && <Sleeper setPaused={setPaused} />}
    </Physics>
  );
}
