import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Lightformer } from '@react-three/drei';
import { HalfFloatType, Object3D, PMREMGenerator, Scene, Vector3, WebGLCubeRenderTarget } from 'three';
import { COLORS, ROOM, SCREEN, WINDOW } from '../config';
import { fx } from '../fx';
import { desk, useDesk } from '../store';
import { programsLinked } from './warm';

/* Moonlight rims the room from the window; a dim sky fill keeps the shadows
   from going pure black. Reflections come from three light shapes (window,
   lamp, monitor) baked once into an environment map, no HDRI download. */

/* Materials need the environment prefiltered (PMREM). three does that the
   first time one is drawn, compiling its 256-sample GGX filter on the spot:
   half a second of frozen page on Windows. Here the filter's shaders are
   issued first and linked off the main thread (systems/warm.js). There's no
   public way to compile them, so this uses PMREMGenerator internals (three
   r183); without them the filter just compiles on first use, as before.
   Returns whether anything was issued. */
function issueFilter(gl, pmrem, target) {
  if (typeof pmrem._setSize !== 'function' || typeof pmrem._allocateTargets !== 'function' || typeof pmrem._compileMaterial !== 'function') return false;
  const bound = gl.getRenderTarget();
  try {
    pmrem._setSize(target.width);
    // Creates the filter's materials and scratch target, reused by fromCubemap() at this size.
    pmrem._allocateTargets().dispose();
    if (!pmrem._ggxMaterial) return false;
    // Its passes draw into render targets: compile them for that output.
    gl.setRenderTarget(target);
    pmrem.compileCubemapShader();
    pmrem._compileMaterial(pmrem._ggxMaterial);
    return true;
  } catch {
    return false;
  } finally {
    gl.setRenderTarget(bound);
  }
}

/* The light shapes, rendered once into a cube map, prefiltered into the
   scene's environment. What drei's <Environment> does with children and
   frames={1}, without the HDR, EXR and gain-map loaders it bundles for files.
   desk.environment resolves once it's in place; materials compile after. */
function Reflections({ resolution, children }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useRef();
  const [shapes] = useState(() => new Scene());
  const target = useMemo(() => {
    const cube = new WebGLCubeRenderTarget(resolution);
    cube.texture.type = HalfFloatType;
    return cube;
  }, [resolution]);
  useEffect(() => () => target.dispose(), [target]);
  useLayoutEffect(() => {
    const autoClear = gl.autoClear;
    gl.autoClear = true;
    camera.current.update(gl, shapes);
    gl.autoClear = autoClear;
    const previous = scene.environment;
    const pmrem = new PMREMGenerator(gl);
    let alive = true;
    let filtered = null;
    const linked = issueFilter(gl, pmrem, target) ? programsLinked(gl, { alive: () => alive }) : Promise.resolve();
    desk.environment = linked.then(() => {
      if (!alive) return;
      filtered = pmrem.fromCubemap(target.texture);
      scene.environment = filtered.texture;
    }).catch(() => {
      // Keep the same light shapes if asynchronous preparation is unavailable.
      // three can prefilter this cubemap on first use. Handle the rejection here
      // even if entry was cancelled before Morph awaited desk.environment.
      if (alive) scene.environment = target.texture;
    });
    return () => {
      alive = false;
      scene.environment = previous;
      filtered?.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, shapes, target]);
  return createPortal(<>{children}<cubeCamera ref={camera} args={[0.1, 1000, target]} /></>, shapes);
}
/* A soft key light beside the camera that rises only while an object is in
   focus, the way a photographer would light a close-up. */
function FocusLight() {
  const light = useRef();
  const camera = useThree((s) => s.camera);
  const state = useMemo(() => ({ level: 0, offset: new Vector3() }), []);
  useFrame((_, dt) => {
    const s = useDesk.getState();
    const want = s.phase === 'ready' && s.focus !== 'overview' && !s.transit ? 1 : 0;
    state.level += (want - state.level) * Math.min(1, dt * 2.2);
    state.offset.set(0.55, 0.42, 0.1).applyMatrix4(camera.matrixWorld);
    light.current.position.copy(state.offset);
    light.current.intensity = 0.2 * state.level * fx.light * (s.lightsOut ? 0.3 : 1);
  });
  return <pointLight ref={light} color="#ffeedd" distance={3} decay={2} intensity={0} />;
}

export default function Lighting() {
  const moon = useRef();
  const fill = useRef();
  const backFill = useRef();
  const low = useDesk((s) => s.quality === 'low');
  const target = useMemo(() => new Object3D(), []);
  const backTarget = useMemo(() => new Object3D(), []);
  const scene = useThree((s) => s.scene);
  useEffect(() => { target.position.set(0.1, 0.8, -0.15); }, [target]);
  useEffect(() => { backTarget.position.set(0.1, 1.48, ROOM.back); }, [backTarget]);

  useFrame(() => {
    const s = useDesk.getState();
    const dark = s.lightsOut ? 0.35 : 1;
    if (moon.current) moon.current.intensity = 0.45 * fx.light * dark;
    if (fill.current) fill.current.intensity = (low ? 0.5 : 0.42) * fx.light * dark;
    if (backFill.current) backFill.current.intensity = 0.75 * fx.light * dark;
    scene.environmentIntensity = 0.55 * fx.light * (s.lamp ? 1 : 0.75) * dark;
  });

  const wz = (WINDOW.z0 + WINDOW.z1) / 2;
  const wy = (WINDOW.y0 + WINDOW.y1) / 2;
  return (
    <>
      <directionalLight ref={moon} position={[ROOM.left - 2.6, 3.1, wz + 0.4]} color={COLORS.moon} target={target} />
      <primitive object={target} />
      <hemisphereLight ref={fill} args={['#929aa8', '#3a2c23']} />
      {/* A broad, shadow-free fill reveals shelf objects and project cards. */}
      <directionalLight ref={backFill} position={[0.8, 2.3, 1.8]} color="#e3e5e8" target={backTarget} />
      <primitive object={backTarget} />
      {!low && <FocusLight />}
      <Reflections resolution={128}>
        <Lightformer form="rect" intensity={1.6} color={COLORS.moon} position={[ROOM.left - 0.1, wy, wz]} rotation={[0, Math.PI / 2, 0]} scale={[WINDOW.z1 - WINDOW.z0, WINDOW.y1 - WINDOW.y0, 1]} />
        <Lightformer form="circle" intensity={3} color={COLORS.lamp} position={[-0.4, 1.12, 0.05]} rotation={[Math.PI / 2, 0, 0]} scale={0.25} />
        <Lightformer form="rect" intensity={1.2} color={COLORS.monitor} position={SCREEN.center} rotation={[0, Math.PI, 0]} scale={[SCREEN.width, SCREEN.height, 1]} />
        <Lightformer form="rect" intensity={0.55} color="#929aa8" position={[0.6, ROOM.ceiling - 0.05, 0.8]} rotation={[Math.PI / 2, 0, 0]} scale={[3, 3, 1]} />
      </Reflections>
    </>
  );
}
