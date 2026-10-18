import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import { MathUtils, Vector3 } from 'three';
import { POSES } from '../config';
import { computePose } from './poses';
import { desk, useDesk } from '../store';

const { ACTION } = CameraControlsImpl;
const DEG = Math.PI / 180;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const p = new Vector3();
const t = new Vector3();

function bezier(a, c, b, k, out) {
  const u = 1 - k;
  return out.set(
    u * u * a.x + 2 * u * k * c.x + k * k * b.x,
    u * u * a.y + 2 * u * k * c.y + k * k * b.y,
    u * u * a.z + 2 * u * k * c.z + k * k * b.z,
  );
}

export default function CameraDirector() {
  const controls = useRef();
  const flight = useRef(null);
  const gyro = useRef({ x: 0, y: 0 });
  const parallax = useRef({ x: 0, y: 0 });
  const { camera, size, scene } = useThree();
  const aspect = size.width / Math.max(1, size.height);

  const free = () => {
    const c = controls.current;
    if (!c) return;
    c.minAzimuthAngle = -Infinity; c.maxAzimuthAngle = Infinity;
    c.minPolarAngle = 0; c.maxPolarAngle = Math.PI;
    c.minDistance = 0; c.maxDistance = Infinity;
  };

  // The overview orbit: about ±25° around, a few degrees up and down, no zoom.
  const constrain = () => {
    const c = controls.current;
    if (!c) return;
    const az = c.azimuthAngle;
    const polar = c.polarAngle;
    c.minAzimuthAngle = az - 25 * DEG; c.maxAzimuthAngle = az + 25 * DEG;
    c.minPolarAngle = polar - 7 * DEG; c.maxPolarAngle = polar + 5 * DEG;
    c.minDistance = c.maxDistance = c.distance;
  };

  const place = (position, target) => {
    const c = controls.current;
    c.setFocalOffset(0, 0, 0, false);
    c.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, false);
    c.update(0);
  };

  useEffect(() => {
    desk.controls = controls.current;
    desk.camera = camera;
    desk.scene = scene;
    desk.place = (pose) => { free(); camera.fov = pose.fov; camera.updateProjectionMatrix(); place(pose.position, pose.target); };
    desk.pose = (id) => computePose(id, camera.aspect);
    desk.focus = (id, { instant = false } = {}) => {
      const state = useDesk.getState();
      if (state.phase !== 'ready') return;
      const target = POSES[id] ? id : 'overview';
      if (target === 'overview') desk.cancelPending?.();
      // Leaving an object puts back whatever it had out (panel, card, sub, book).
      if (target !== state.focus) desk.closeDetail?.();
      const pose = computePose(target, camera.aspect);
      useDesk.setState({ focus: target, hovered: null });
      desk.bridge?.setFocus(target);
      free();
      controls.current.enabled = false;
      controls.current.setFocalOffset(0, 0, 0, false);
      if (instant || state.reducedMotion) {
        const veil = desk.veil;
        const cut = () => {
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
          place(pose.position, pose.target);
          flight.current = null;
          arrive(target);
        };
        if (veil && !instant) veil(cut); else cut();
        return;
      }
      const from = camera.position.clone();
      const fromTarget = controls.current.getTarget(new Vector3());
      const distance = from.distanceTo(pose.position);
      // Already there (Reset, Overview at the overview): no flight. A fixed
      // lift on a zero-length flight bobbed the whole room up and down.
      if (distance < 0.01 && fromTarget.distanceTo(pose.target) < 0.01) {
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
        flight.current = null;
        arrive(target);
        return;
      }
      const lift = new Vector3().addVectors(from, pose.position).multiplyScalar(0.5);
      lift.y += Math.min(0.06, distance * 0.3) + distance * 0.08;
      lift.z += distance * 0.12;
      flight.current = {
        from, fromTarget, to: pose.position, toTarget: pose.target, ctrl: lift, target,
        fromFov: camera.fov, toFov: pose.fov,
        start: performance.now(), duration: MathUtils.clamp(900 + distance * 260, 1000, 1400),
      };
      useDesk.setState({ transit: true });
      if (distance > 0.35) desk.sfx?.whoosh();
    };
    desk.back = () => {
      desk.cancelPending?.();
      desk.closeDetail?.();
      desk.terminal?.blur();
      useDesk.setState({ paletteOpen: false });
      desk.focus('overview');
      desk.root?.querySelector('[data-desk-overview]')?.focus({ preventScroll: true });
    };
    desk.cancelFlight = () => { flight.current = null; };
    // The morph hands the camera over once it lands.
    desk.settle = () => { flight.current = null; arrive(useDesk.getState().focus); };
  });

  const arrive = (id) => {
    const c = controls.current;
    useDesk.setState({ transit: false });
    if (id === 'overview') {
      constrain();
      c.enabled = true;
    }
    window.dispatchEvent(new CustomEvent('desk:arrive', { detail: id }));
  };

  // Phones: tilt to look around (iOS asks for permission on a tap).
  useEffect(() => {
    const onTilt = (e) => {
      if (e.gamma == null) return;
      gyro.current.x = MathUtils.clamp(e.gamma / 30, -1, 1);
      gyro.current.y = MathUtils.clamp((e.beta - 45) / 30, -1, 1);
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, []);

  // Keep the framing right when the window resizes or rotates.
  useEffect(() => {
    const state = useDesk.getState();
    if (state.phase !== 'ready' || flight.current) return;
    const pose = computePose(state.focus, aspect);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    free();
    place(pose.position, pose.target);
    if (state.focus === 'overview') constrain();
  }, [aspect, camera]);

  useFrame((state, dt) => {
    const c = controls.current;
    const f = flight.current;
    if (!c) return;
    const s = useDesk.getState();
    if (s.phase !== 'ready') { flight.current = null; return; }
    if (f) {
      const k = Math.min(1, (performance.now() - f.start) / f.duration);
      const e = ease(k);
      bezier(f.from, f.ctrl, f.to, e, p);
      t.lerpVectors(f.fromTarget, f.toTarget, e);
      camera.fov = MathUtils.lerp(f.fromFov, f.toFov, e);
      camera.updateProjectionMatrix();
      c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, false);
      if (k >= 1) {
        flight.current = null;
        arrive(f.target);
      }
      return;
    }
    if (s.focus !== 'overview') {
      // Keep the object clear of the detail panel: left of it on wide screens,
      // above the bottom sheet on phones.
      if (s.transit) return;
      const d = camera.position.distanceTo(c.getTarget(t));
      const h = 2 * d * Math.tan((camera.fov * Math.PI) / 360);
      const w = h * camera.aspect;
      const open = s.panel && !s.inspect && !s.card;
      const ox = open && !s.portrait && camera.aspect > 1.2 ? w * 0.15 : 0;
      // camera-controls applies focal y inverted: positive lifts the subject.
      const oy = open && (s.portrait || camera.aspect <= 1.2) ? h * 0.27 : 0;
      c.setFocalOffset(ox, oy, 0, !s.reducedMotion);
      return;
    }
    // A still pointer means a still camera. Filter small parallax changes so
    // sensor noise and sweeping the mouse across controls cannot shake the room.
    const px = s.reducedMotion ? 0 : (s.portrait ? gyro.current.x : state.pointer.x) * 0.006;
    const py = s.reducedMotion ? 0 : (s.portrait ? -gyro.current.y : state.pointer.y) * 0.004;
    const blend = 1 - Math.exp(-Math.min(dt, 0.1) * 3);
    parallax.current.x += (px - parallax.current.x) * blend;
    parallax.current.y += (py - parallax.current.y) * blend;
    c.setFocalOffset(parallax.current.x, parallax.current.y, 0, true);
  });

  return (
    <CameraControls
      ref={controls}
      makeDefault
      smoothTime={0.45}
      draggingSmoothTime={0.24}
      azimuthRotateSpeed={0.28}
      polarRotateSpeed={0.24}
      mouseButtons={{ left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.NONE, wheel: ACTION.NONE }}
      touches={{ one: ACTION.TOUCH_ROTATE, two: ACTION.NONE, three: ACTION.NONE }}
      enabled={false}
    />
  );
}
