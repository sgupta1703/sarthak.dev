import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, Group, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { DESK, SPOTS } from '../config';
import { box, mergeByMaterial, part, plane, rbox } from './geometry';
import { metal, plastic } from '../materials/library';
import { procedural } from '../materials/procedural';
import { drawLingua } from './screens/lingua';

const W = 0.312;
const D = 0.218;
const LID_ANGLE = 1.86; // radians from closed

function keysMaterial() {
  return procedural(new MeshStandardMaterial({ color: '#16181c', roughness: 0.7 }), {
    key: 'laptop-keys',
    uniforms: {},
    pattern: `
      vec2 kp = vDkPos.xz / vec2(0.0182, 0.0182);
      vec2 f = abs(fract(kp) - 0.5);
      float gap = step(0.43, max(f.x, f.y));`,
    color: 'diffuseColor.rgb = mix(vec3(0.075, 0.08, 0.09), vec3(0.012), gap);',
    roughness: 'roughnessFactor = mix(0.55, 0.85, gap);',
  });
}

/* An open aluminium laptop showing Lingua's teacher dashboard. */
export default function Laptop() {
  const { base, lid, screen } = useMemo(() => {
    const alu = metal({ color: '#b9bdc3', roughness: 0.3, axis: 'x', streak: 1200 });
    const g = new Group();
    part(g, rbox(W, 0.012, D, 0.005, 3), alu, [0, 0.006, 0]).castShadow = true;
    part(g, plane(W - 0.03, 0.105), keysMaterial(), [0, 0.01205, -0.03], [-Math.PI / 2, 0, 0]);
    part(g, plane(0.11, 0.07), plastic({ color: '#a9adb3', roughness: 0.32 }), [0, 0.01204, 0.06], [-Math.PI / 2, 0, 0]);
    const base = mergeByMaterial(g);

    const lid = new Group();
    const shell = new Group();
    part(shell, rbox(W, 0.2, 0.006, 0.005, 3), alu, [0, 0.1, 0]).castShadow = true;
    part(shell, box(W - 0.008, 0.192, 0.0008), plastic({ color: '#050506', roughness: 0.25 }), [0, 0.1, 0.0031]);
    lid.add(mergeByMaterial(shell));

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    drawLingua(canvas);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    const screenMat = new MeshStandardMaterial({ color: new Color('#000000'), roughness: 0.34, emissive: new Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.85 });
    return { base, lid, screen: { material: screenMat, texture: tex } };
  }, []);

  useEffect(() => {
    // Redraw once Geist has loaded, so the dashboard isn't in a fallback face.
    document.fonts?.ready.then(() => {
      drawLingua(screen.texture.image);
      screen.texture.needsUpdate = true;
    });
    return () => { screen.texture.dispose(); screen.material.dispose(); };
  }, [screen]);

  return (
    <group position={[SPOTS.laptop[0], DESK.top, SPOTS.laptop[2]]} rotation={[0, -0.42, 0]}>
      <primitive object={base} />
      <group position={[0, 0.012, -D / 2 + 0.004]} rotation={[-(LID_ANGLE - Math.PI / 2), 0, 0]}>
        <primitive object={lid} />
        <mesh material={screen.material} position={[0, 0.1, 0.0036]}>
          <planeGeometry args={[W - 0.026, 0.178]} />
        </mesh>
      </group>
    </group>
  );
}
