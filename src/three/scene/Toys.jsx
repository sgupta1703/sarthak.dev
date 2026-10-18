import { Suspense, lazy, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Box3, CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { DESK, SPOTS } from '../config';
import { lathe } from './geometry';
import { drawCanLabel } from './screens/labels';
import { desk, useDesk } from '../store';

/* The things you can pick up and throw: the duck, two cans and two pens.
   Each is one Object3D that sits still until the first touch; then Rapier
   loads, the same objects move into rigid bodies at the same poses, and the
   grab that started it carries on. */

// Rapier is large (about 600KB compressed). Fetch its module on toy hover or
// after the ready desk has been quiet, but only mount physics on a real grab.
// Save-Data skips both speculative paths; grabbing still loads it normally.
const loadPhysics = () => import('../systems/PhysicsWorld');
const PhysicsWorld = lazy(loadPhysics);
let physicsRequested = false;
const canPrefetchPhysics = () => {
  const s = useDesk.getState();
  return !physicsRequested && !navigator.connection?.saveData && !document.hidden
    && s.phase === 'ready' && !s.transit && !s.physics;
};
const prefetchPhysics = () => {
  if (!canPrefetchPhysics() || desk.holding) return;
  physicsRequested = true;
  loadPhysics().catch(() => { physicsRequested = false; });
};

const CAN_PROFILE = [[0, 0], [0.026, 0], [0.031, 0.006], [0.033, 0.014], [0.033, 0.108], [0.029, 0.118], [0.027, 0.122], [0.025, 0.1225], [0, 0.121]];

function canObject(label) {
  const g = lathe(CAN_PROFILE, 40);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / 0.1225);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  drawCanLabel(canvas, label);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  document.fonts?.ready.then(() => { drawCanLabel(canvas, label); tex.needsUpdate = true; });
  const mesh = new Mesh(g, new MeshStandardMaterial({ map: tex, metalness: 0.75, roughness: 0.28 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* Recentre a mesh from a loaded scene so its own origin sits at its middle. */
function lift(mesh) {
  mesh.updateWorldMatrix(true, false);
  const bounds = new Box3().setFromObject(mesh);
  const center = bounds.getCenter(new Vector3());
  const m = mesh.clone();
  mesh.matrixWorld.decompose(m.position, m.quaternion, m.scale);
  m.position.sub(center);
  m.castShadow = true;
  m.receiveShadow = true;
  const g = new Group();
  g.add(m);
  return { object: g, size: bounds.getSize(new Vector3()) };
}

function useToys() {
  const duck = useGLTF('/3d/models/duck.glb', false, true);
  const stationery = useGLTF('/3d/models/stationery.glb', false, true);
  return useMemo(() => {
    const toys = [];
    const d = duck.scene.clone(true);
    d.scale.setScalar(0.24);
    d.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const duckGroup = new Group();
    duckGroup.add(d);
    toys.push({ id: 'duck', object: duckGroup, sound: 'squeak', mass: 0.05, rest: { position: [SPOTS.duck[0], DESK.top, SPOTS.duck[2]], rotation: [0, -0.6, 0] } });
    toys.push({ id: 'can-a', object: canObject(), sound: 'can', mass: 0.02, rest: { position: [SPOTS.cans[0], DESK.top, SPOTS.cans[2]], rotation: [0, 2.2, 0] } });
    toys.push({ id: 'can-b', object: canObject({ base: '#3c1f2e', accent: '#7fe0c4', name: 'LATE LAB', sub: 'citrus seltzer' }), sound: 'can', mass: 0.02, rest: { position: [SPOTS.cans[0] + 0.075, DESK.top, SPOTS.cans[2] - 0.04], rotation: [0, 0.6, 0] } });
    const src = stationery.scene.clone(true);
    src.updateMatrixWorld(true);
    const pens = [];
    src.traverse((o) => { if (o.isMesh && /pen_red|pen_blue/.test(`${o.name} ${o.parent?.name ?? ''}`)) pens.push(o); });
    // One pen on the legal pad, one beside the keyboard.
    const spots = [[SPOTS.notepad[0] + 0.01, SPOTS.notepad[2] - 0.01, 0.45, 0.0084], [-0.24, 0.205, 1.35, 0]];
    pens.slice(0, 2).forEach((mesh, i) => {
      const { object, size } = lift(mesh);
      const [x, z, rot, pad] = spots[i];
      toys.push({ id: `pen-${i}`, object, sound: 'pen', mass: 0.01, rest: { position: [x, DESK.top + size.y / 2 + pad, z], rotation: [0, rot, 0] } });
    });
    return toys;
  }, [duck, stationery]);
}

/* Before physics: the toys rest where they are; a click squeaks the duck,
   a press starts loading Rapier and becomes a grab once it's ready. */
function StillToy({ toy }) {
  return (
    <group position={toy.rest.position} rotation={toy.rest.rotation}
      onPointerDown={(e) => {
        if (useDesk.getState().phase !== 'ready') return;
        e.stopPropagation();
        desk.toys.press(toy.id, e);
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'grab';
        if (useDesk.getState().phase === 'ready') prefetchPhysics();
      }}
      onPointerOut={() => { document.body.style.cursor = ''; }}>
      <primitive object={toy.object} />
    </group>
  );
}

export default function Toys() {
  const toys = useToys();
  const physics = useDesk((s) => s.physics);
  const ready = useDesk((s) => s.phase === 'ready' && !s.transit);
  const squash = useRef(new Map());

  useEffect(() => {
    if (!ready || physics || physicsRequested) return undefined;
    let timer = 0;
    let idle = 0;
    let cancelled = false;
    const connection = navigator.connection;
    const cancel = () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback?.(idle);
      timer = 0;
      idle = 0;
    };
    const warm = () => {
      idle = 0;
      if (cancelled || !canPrefetchPhysics()) return;
      // A render-quality switch may still be warming shaders while ready.
      if (desk.holding) { schedule(); return; }
      prefetchPhysics();
    };
    const schedule = () => {
      cancel();
      if (cancelled || !canPrefetchPhysics()) return;
      timer = setTimeout(() => {
        timer = 0;
        if (cancelled || !canPrefetchPhysics()) return;
        if (window.requestIdleCallback) idle = window.requestIdleCallback(warm);
        else warm();
      }, 1500);
    };
    // Let camera gestures, typing and shader warm-up finish first. A hidden
    // tab or an exit cancels work that has not yet started downloading.
    const activity = ['pointermove', 'pointerdown', 'keydown'];
    activity.forEach((event) => window.addEventListener(event, schedule, { passive: true }));
    document.addEventListener('visibilitychange', schedule);
    connection?.addEventListener?.('change', schedule);
    schedule();
    return () => {
      cancelled = true;
      cancel();
      activity.forEach((event) => window.removeEventListener(event, schedule));
      document.removeEventListener('visibilitychange', schedule);
      connection?.removeEventListener?.('change', schedule);
    };
  }, [ready, physics]);

  useEffect(() => {
    desk.toys = {
      list: toys,
      // A press on a toy before physics exists: remember it, start loading.
      press(id, e) {
        const pending = { id, x: e.clientX, y: e.clientY, t: performance.now(), released: false };
        desk.toys.pending = pending;
        // A quick click shouldn't wait for physics: the duck squeaks right away.
        window.addEventListener('pointerup', (up) => {
          pending.released = true;
          const click = Math.hypot(up.clientX - pending.x, up.clientY - pending.y) < 5 && performance.now() - pending.t < 350;
          if (click && id === 'duck') desk.toys.squeak('duck');
        }, { once: true });
        if (!useDesk.getState().physics) useDesk.setState({ physics: true });
      },
      tear() {
        if (useDesk.getState().physics && desk.physics.tear) return desk.physics.tear();
        desk.toys.pending = { paper: true };
        useDesk.setState({ physics: true });
      },
      squeak(id) {
        squash.current.set(id, performance.now());
        desk.sfx?.squeak();
        const n = useDesk.getState().bump('squeaks');
        if (n >= 5) desk.achieve?.('duck');
      },
    };
  }, [toys]);

  // The duck squashes a little when squeezed.
  useFrame(() => {
    const t0 = squash.current.get('duck');
    if (!t0) return;
    const k = (performance.now() - t0) / 260;
    const duck = toys[0].object.children[0];
    if (k >= 1) { duck.scale.setScalar(0.24); squash.current.delete('duck'); return; }
    const s = Math.sin(k * Math.PI);
    duck.scale.set(0.24 * (1 + s * 0.12), 0.24 * (1 - s * 0.18), 0.24 * (1 + s * 0.12));
  });

  if (!physics) return toys.map((t) => <StillToy key={t.id} toy={t} />);
  return (
    <Suspense fallback={toys.map((t) => <StillToy key={t.id} toy={t} />)}>
      <PhysicsWorld toys={toys} />
    </Suspense>
  );
}
