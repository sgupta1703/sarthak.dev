import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial, Vector3 } from 'three';
import { COLORS, DESK, SPOTS, QUALITY, LAMP_POSE } from '../config';
import { cyl, lathe, mergeByMaterial, part, torus } from './geometry';
import { glow, metal, plastic } from '../materials/library';
import { NOISE } from '../materials/glsl';
import { fx } from '../fx';
import { desk, useDesk } from '../store';
import { createShadowCache } from '../systems/shadowCache';

const LOWER = 0.33;
const UPPER = 0.31;
const CONE = 0.62;

/* A faint cone of light: brightest on its axis near the bulb, fading to
   nothing before it reaches the desk, so it never shows a hard edge. */
function coneMaterial() {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(COLORS.lamp) }, uIntensity: { value: 0.12 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vT;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vT = clamp(-position.y / ${CONE.toFixed(3)} + 0.5, 0.0, 1.0);
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity, uTime;
      varying float vT;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      ${NOISE}
      void main() {
        float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float core = pow(facing, 2.2);
        float along = smoothstep(0.0, 0.08, vT) * pow(1.0 - vT, 1.6);
        float dust = 0.75 + 0.25 * dkNoise(vLocal * 9.0 + vec3(0.0, uTime * 0.05, 0.0));
        gl_FragColor = vec4(uColor * core * along * dust * uIntensity, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
}

/* Dust drifting through the beam. */
function motes(count = 70) {
  const geometry = new BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = 0.15 + Math.random() * 0.75;
    const r = Math.sqrt(Math.random()) * t * 0.18;
    const a = Math.random() * Math.PI * 2;
    pos.set([Math.cos(a) * r, -t * CONE, Math.sin(a) * r], i * 3);
    seed[i] = Math.random();
  }
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
  const material = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new Color(COLORS.lamp) }, uLevel: { value: 1 }, uPixel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uPixel;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.02 + aSeed * 0.03) + aSeed * 50.0;
        p.x += sin(t * 2.1) * 0.02;
        p.z += cos(t * 1.7) * 0.02;
        p.y += sin(t) * 0.03;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.9 + aSeed * 1.1) * uPixel * (1.0 / -mv.z);
        vAlpha = 0.35 + 0.65 * abs(sin(t * 3.0 + aSeed * 9.0));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uLevel;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha * uLevel;
        gl_FragColor = vec4(uColor * a * 0.32, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  return { geometry, material };
}

export default function Lamp() {
  const { camera, gl } = useThree();
  const quality = useDesk((s) => s.quality);
  const low = quality === 'low';
  const yawRef = useRef();
  const shoulderRef = useRef();
  const elbowRef = useRef();
  const headRef = useRef();
  const spotRef = useRef();
  const target = useMemo(() => new Object3D(), []);
  const bulbOn = useMemo(() => glow(COLORS.lamp, 7), []);
  const bulbOff = useMemo(() => plastic({ color: '#8d8a84', roughness: 0.4 }), []);
  const bulbRef = useRef();
  const coneRef = useRef();
  const motesRef = useRef();
  const bounceRef = useRef();
  const tmp = useMemo(() => ({ a: new Vector3(), b: new Vector3() }), []);
  const cone = useMemo(coneMaterial, []);
  const dust = useMemo(() => motes(), []);
  const shadows = useRef(null);

  const parts = useMemo(() => {
    const steel = metal({ color: '#22252a', roughness: 0.35, axis: 'y', streak: 500 });
    const joint = metal({ color: '#8b8f95', roughness: 0.3, axis: 'x' });
    const build = (fn) => { const g = new Group(); fn(g); return mergeByMaterial(g, { castShadow: true }); };
    const base = build((g) => {
      part(g, lathe([[0, 0], [0.078, 0], [0.08, 0.006], [0.074, 0.018], [0.02, 0.022], [0, 0.022]], 48), steel);
      part(g, cyl(0.012, 0.014, 0.03, 16), joint, [0, 0.035, 0]);
    });
    const arm = (length) => build((g) => {
      for (const x of [-0.011, 0.011]) part(g, cyl(0.0035, 0.0035, length, 10), steel, [x, length / 2, 0]);
      part(g, cyl(0.009, 0.009, 0.03, 14), joint, [0, 0, 0], [0, 0, Math.PI / 2]);
    });
    const head = build((g) => {
      part(g, lathe([[0.016, 0.012], [0.02, 0], [0.034, -0.03], [0.062, -0.1], [0.066, -0.104], [0.06, -0.104], [0.03, -0.034], [0.014, 0.0]], 40), steel);
      part(g, cyl(0.009, 0.009, 0.034, 14), joint, [0, 0.014, 0], [0, 0, Math.PI / 2]);
      part(g, torus(0.064, 0.0025, 8, 40), joint, [0, -0.103, 0], [Math.PI / 2, 0, 0]);
    });
    head.children.forEach((m) => { m.material.side = DoubleSide; });
    // Inside the shade: a socket, a pear-shaped bulb whose end shows at the
    // opening, and a cream lining that glows while the lamp is on.
    const socket = new Mesh(cyl(0.0135, 0.0135, 0.024, 20), joint);
    socket.position.y = -0.018;
    const bulb = lathe([[0.011, 0], [0.012, -0.012], [0.02, -0.024], [0.028, -0.038], [0.03, -0.05], [0.027, -0.062], [0.018, -0.071], [0.008, -0.076], [0, -0.077]], 32);
    const liner = new Mesh(lathe([[0.0125, -0.001], [0.0285, -0.035], [0.0585, -0.102]], 40), new MeshStandardMaterial({ color: '#efe6d6', roughness: 0.6, emissive: COLORS.lamp, emissiveIntensity: 0, side: DoubleSide }));
    return { base, lower: arm(LOWER), upper: arm(UPPER), head, socket, bulb, liner };
  }, []);

  useEffect(() => {
    desk.lampTarget = target;
  }, [target]);

  // Shadows follow the tier as it commits, so shaders compiled for a new tier
  // (systems/warm.js) already see the light casting or not.
  useLayoutEffect(() => {
    const spot = spotRef.current;
    const size = (QUALITY[quality] || QUALITY.high).shadowMap;
    spot.castShadow = size > 0;
    if (size && spot.shadow.mapSize.x !== size) {
      spot.shadow.mapSize.set(size, size);
      spot.shadow.map?.dispose();
      spot.shadow.map = null;
    }
  }, [quality]);

  // Match the grabbed point's projected movement to the pointer. Fixed angle
  // signs feel inverted as soon as the camera moves to the other side.
  const drag = useRef(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    const xAxis = new Vector3(1, 0, 0);
    const yAxis = new Vector3(0, 1, 0);
    const project = (pose, point) => {
      const v = point.clone().applyAxisAngle(xAxis, pose.head);
      v.y += UPPER;
      v.applyAxisAngle(xAxis, pose.elbow);
      v.y += LOWER;
      v.applyAxisAngle(xAxis, pose.shoulder).applyAxisAngle(yAxis, pose.yaw);
      v.add(new Vector3(SPOTS.lamp[0], DESK.top + 0.045, SPOTS.lamp[2])).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return { x: v.x * rect.width / 2, y: -v.y * rect.height / 2 };
    };
    const move = (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
      const pose = { ...(useDesk.getState().lampPose || LAMP_POSE) };
      const p = project(pose, d.point);
      const yaw = project({ ...pose, yaw: pose.yaw + 0.01 }, d.point);
      const head = project({ ...pose, head: pose.head + 0.01 }, d.point);
      const a = (yaw.x - p.x) / 0.01, b = (head.x - p.x) / 0.01;
      const c = (yaw.y - p.y) / 0.01, f = (head.y - p.y) / 0.01;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      // Damped least squares stays smooth when the two hinge directions
      // nearly overlap on screen. Limit large pointer jumps to a small turn.
      const aa = a * a + c * c + 100, ab = a * b + c * f, bb = b * b + f * f + 100;
      const u = a * dx + c * dy, v = b * dx + f * dy;
      const determinant = aa * bb - ab * ab;
      const turn = (n) => Math.max(-0.12, Math.min(0.12, n));
      pose.yaw = Math.min(1.3, Math.max(0.12, pose.yaw + turn((bb * u - ab * v) / determinant)));
      pose.head = Math.min(-1.5, Math.max(-2.75, pose.head + turn((aa * v - ab * u) / determinant)));
      d.x = e.clientX;
      d.y = e.clientY;
      d.moved = true;
      useDesk.setState({ lampPose: pose });
    };
    const up = (e) => {
      if (!drag.current || e?.pointerId !== undefined && e.pointerId !== drag.current.pointerId) return;
      suppressClick.current = drag.current.moved;
      const { capture, pointerId } = drag.current;
      drag.current = null;
      if (capture?.hasPointerCapture(pointerId)) capture.releasePointerCapture(pointerId);
      document.body.style.cursor = '';
      if (useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
    return () => {
      up();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
    };
  }, [camera, gl]);
  const headEvents = {
    onPointerOver: () => {
      if (desk.controls) desk.controls.enabled = false;
      if (!desk.lampHinted) { desk.lampHinted = true; desk.hint?.('Click the lamp to switch it. Drag the shade to aim it.'); }
    },
    onPointerOut: () => { if (!drag.current && useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true; },
    onPointerDown: (e) => {
      if (useDesk.getState().phase !== 'ready') return;
      e.stopPropagation();
      if (desk.controls) desk.controls.enabled = false;
      suppressClick.current = false;
      e.target.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, capture: e.target, point: headRef.current.worldToLocal(e.point.clone()), moved: false };
      document.body.style.cursor = 'grabbing';
    },
    onClick: (e) => {
      e.stopPropagation();
      if (!suppressClick.current && useDesk.getState().phase === 'ready') desk.activate?.('lamp');
      suppressClick.current = false;
    },
  };

  useFrame((state) => {
    const s = useDesk.getState();
    const pose = s.lampPose || LAMP_POSE;
    yawRef.current.rotation.y = pose.yaw;
    shoulderRef.current.rotation.x = pose.shoulder;
    elbowRef.current.rotation.x = pose.elbow;
    headRef.current.rotation.x = pose.head;
    const on = s.lamp && s.lights !== false;
    const level = (on ? 1 : 0) * fx.light;
    const tier = QUALITY[s.quality] || QUALITY.high;
    if (spotRef.current) {
      spotRef.current.intensity = 3.4 * level;
      if (!shadows.current) shadows.current = createShadowCache(spotRef.current);
      shadows.current(state.scene);
    }
    bulbRef.current.material = level > 0.05 ? bulbOn : bulbOff;
    parts.liner.material.emissiveIntensity = 0.55 * level;
    // Fake one bounce: warm fill rising from wherever the beam meets the desk.
    if (bounceRef.current && spotRef.current) {
      spotRef.current.getWorldPosition(tmp.a);
      target.getWorldPosition(tmp.b);
      tmp.b.sub(tmp.a).normalize();
      const t = tmp.b.y < -0.05 ? (DESK.top - tmp.a.y) / tmp.b.y : 0.4;
      bounceRef.current.position.copy(tmp.a).addScaledVector(tmp.b, Math.min(t, 1.2));
      bounceRef.current.position.y += 0.14;
      bounceRef.current.intensity = 0.45 * level;
    }
    cone.uniforms.uIntensity.value = 0.18 * level;
    cone.uniforms.uTime.value = state.clock.elapsedTime;
    dust.material.uniforms.uTime.value = state.clock.elapsedTime;
    dust.material.uniforms.uLevel.value = level;
    dust.material.uniforms.uPixel.value = state.size.height * 0.004 * state.viewport.dpr;
    coneRef.current.visible = motesRef.current.visible = tier.volumetrics && level > 0.01;
  });

  return (
    <>
    {!low && <pointLight ref={bounceRef} color="#ffbe85" distance={2.4} decay={2} intensity={0} />}
    <group position={[SPOTS.lamp[0], DESK.top, SPOTS.lamp[2]]} name="lamp">
      <primitive object={parts.base} />
      <group ref={yawRef} position={[0, 0.045, 0]}>
        <group ref={shoulderRef}>
          <primitive object={parts.lower} />
          <group ref={elbowRef} position={[0, LOWER, 0]}>
            <primitive object={parts.upper} />
            <group ref={headRef} position={[0, UPPER, 0]}>
              <primitive object={parts.head} {...headEvents} />
              <primitive object={parts.socket} />
              <primitive object={parts.liner} />
              <mesh ref={bulbRef} geometry={parts.bulb} position={[0, -0.028, 0]} material={bulbOn} />
              <spotLight
                ref={spotRef}
                position={[0, -0.05, 0]}
                color={COLORS.lamp}
                angle={0.82}
                penumbra={0.78}
                decay={2}
                distance={0}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-bias={-0.00025}
                shadow-normalBias={0.012}
                shadow-radius={5}
                shadow-camera-near={0.04}
                shadow-camera-far={2.2}
                target={target}
              />
              <primitive object={target} position={[0, -1, 0]} />
              <mesh ref={coneRef} material={cone} position={[0, -0.05 - CONE / 2, 0]} renderOrder={3}>
                <cylinderGeometry args={[0.03, 0.42, CONE, 40, 1, true]} />
              </mesh>
              <points ref={motesRef} geometry={dust.geometry} material={dust.material} position={[0, -0.05, 0]} renderOrder={4} />
            </group>
          </group>
        </group>
      </group>
    </group>
    </>
  );
}

