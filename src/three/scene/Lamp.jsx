import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Object3D, ShaderMaterial, Vector3 } from 'three';
import { COLORS, DESK, SPOTS, QUALITY, LAMP_POSE } from '../config';
import { cyl, lathe, mergeByMaterial, part, torus, tube } from './geometry';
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
      part(g, tube([[0, 0.04, 0.012], [0, length * 0.5, 0.02], [0, length - 0.04, 0.012]], 0.0012, 20, 5), joint);
      part(g, cyl(0.009, 0.009, 0.03, 14), joint, [0, 0, 0], [0, 0, Math.PI / 2]);
    });
    const head = build((g) => {
      part(g, lathe([[0.016, 0.012], [0.02, 0], [0.034, -0.03], [0.062, -0.1], [0.066, -0.104], [0.06, -0.104], [0.03, -0.034], [0.014, 0.0]], 40), steel);
      part(g, cyl(0.009, 0.009, 0.034, 14), joint, [0, 0.014, 0], [0, 0, Math.PI / 2]);
      part(g, torus(0.064, 0.0025, 8, 40), joint, [0, -0.103, 0], [Math.PI / 2, 0, 0]);
    });
    head.children.forEach((m) => { m.material.side = DoubleSide; });
    return { base, lower: arm(LOWER), upper: arm(UPPER), head };
  }, []);

  useEffect(() => {
    desk.lampTarget = target;
  }, [target]);

  // Drag the shade to aim the light: sideways turns the base, up and down tips the head.
  const drag = useRef(null);
  useEffect(() => {
    const move = (e) => {
      const d = drag.current;
      if (!d) return;
      const pose = { ...(useDesk.getState().lampPose || LAMP_POSE) };
      pose.yaw = Math.min(1.3, Math.max(0.12, pose.yaw - (e.clientX - d.x) * 0.005));
      pose.head = Math.min(-1.5, Math.max(-2.75, pose.head + (e.clientY - d.y) * 0.005));
      d.x = e.clientX;
      d.y = e.clientY;
      d.moved = true;
      useDesk.setState({ lampPose: pose });
    };
    const up = () => {
      if (!drag.current) return;
      drag.current = null;
      document.body.style.cursor = '';
      if (useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, []);
  const headEvents = {
    onPointerOver: () => {
      if (desk.controls) desk.controls.enabled = false;
      if (!desk.lampHinted) { desk.lampHinted = true; desk.hint?.('Click the lamp to switch it. Drag the shade to aim it.'); }
    },
    onPointerOut: () => { if (!drag.current && useDesk.getState().focus === 'overview' && desk.controls) desk.controls.enabled = true; },
    onPointerDown: (e) => {
      if (useDesk.getState().phase !== 'ready') return;
      drag.current = { x: e.clientX, y: e.clientY, moved: false };
      document.body.style.cursor = 'grabbing';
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
      spotRef.current.intensity = 4.2 * level;
      spotRef.current.castShadow = tier.shadowMap > 0;
      if (tier.shadowMap && spotRef.current.shadow.mapSize.x !== tier.shadowMap) {
        spotRef.current.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
        spotRef.current.shadow.map?.dispose();
        spotRef.current.shadow.map = null;
      }
      if (!shadows.current) shadows.current = createShadowCache(spotRef.current);
      shadows.current(state.scene);
    }
    bulbRef.current.material = level > 0.05 ? bulbOn : bulbOff;
    // Fake one bounce: warm fill rising from wherever the beam meets the desk.
    if (bounceRef.current && spotRef.current) {
      spotRef.current.getWorldPosition(tmp.a);
      target.getWorldPosition(tmp.b);
      tmp.b.sub(tmp.a).normalize();
      const t = tmp.b.y < -0.05 ? (DESK.top - tmp.a.y) / tmp.b.y : 0.4;
      bounceRef.current.position.copy(tmp.a).addScaledVector(tmp.b, Math.min(t, 1.2));
      bounceRef.current.position.y += 0.14;
      bounceRef.current.intensity = 0.55 * level;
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
    <pointLight ref={bounceRef} color="#ffbe85" distance={2.4} decay={2} intensity={0} />
    <group position={[SPOTS.lamp[0], DESK.top, SPOTS.lamp[2]]} name="lamp">
      <primitive object={parts.base} />
      <group ref={yawRef} position={[0, 0.045, 0]}>
        <group ref={shoulderRef}>
          <primitive object={parts.lower} />
          <group ref={elbowRef} position={[0, LOWER, 0]}>
            <primitive object={parts.upper} />
            <group ref={headRef} position={[0, UPPER, 0]}>
              <primitive object={parts.head} {...headEvents} />
              <mesh ref={bulbRef} position={[0, -0.05, 0]} material={bulbOn}>
                <sphereGeometry args={[0.022, 20, 14]} />
              </mesh>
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

