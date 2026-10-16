import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { DESK, SPOTS } from '../config';
import { procedural } from '../materials/procedural';
import { bookList } from './bookList';
import { desk, useDesk } from '../store';

const ROW = 96;

function spineAtlas(books) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = ROW * 8;
  const paint = () => {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    books.forEach((b, i) => {
      const y = i * ROW;
      ctx.fillStyle = '#fff';
      ctx.fillRect(40, y + 14, 6, ROW - 28);
      ctx.fillRect(canvas.width - 46, y + 14, 6, ROW - 28);
      ctx.font = '700 46px Geist, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.title.toUpperCase(), 80, y + ROW / 2 + 2);
      ctx.font = '500 26px "Geist Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(b.kind === 'certs' ? `${b.items.length} certs` : b.kind === 'minor' ? 'minor' : `${b.items.length} course${b.items.length > 1 ? 's' : ''}`, canvas.width - 80, y + ROW / 2 + 2);
      ctx.textAlign = 'left';
    });
  };
  paint();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, paint };
}

function bookMaterial(atlas, rows) {
  const mat = new MeshStandardMaterial({ roughness: 0.78 });
  procedural(mat, {
    key: 'book',
    uniforms: { uSpines: { value: atlas }, uGold: { value: new Color('#e3c27a') } },
    fragmentHead: 'varying float vBook;',
    pattern: `
      vec3 n = vDkNormal;
      float pages = step(abs(n.y), 0.5) * (1.0 - step(0.5, n.z));
      float spine = step(0.5, n.z);
      float ink = 0.0;
      if (spine > 0.5) {
        vec2 suv = vec2(vDkPos.x + 0.5, vDkPos.y + 0.5);
        ink = texture2D(uSpines, vec2(suv.x, 1.0 - (vBook + 1.0 - suv.y) / ${rows}.0)).r;
      }
      float lines = 0.85 + 0.15 * step(0.5, fract(vDkPos.y * 60.0));
      float cloth = dkNoise(vDkPos * vec3(400.0, 400.0, 400.0));`,
    color: `
      if (pages > 0.5) diffuseColor.rgb = vec3(0.86, 0.82, 0.72) * lines;
      else diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.15 * cloth), uGold, ink);`,
    roughness: 'roughnessFactor = pages > 0.5 ? 0.95 : mix(roughnessFactor, 0.35, ink);',
    metalness: 'metalnessFactor = ink * 0.6;',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBook;\nvarying float vBook;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBook = aBook;');
  };
  return mat;
}

/* The stack on the desk: coursework, the minor and certifications. */
export default function Books() {
  const books = useMemo(bookList, []);
  const { mesh, atlas, placements } = useMemo(() => {
    const { tex, paint } = spineAtlas(books);
    const material = bookMaterial(tex, 8);
    const geometry = new BoxGeometry(1, 1, 1);
    geometry.setAttribute('aBook', new InstancedBufferAttribute(new Float32Array(books.map((_, i) => i)), 1));
    const mesh = new InstancedMesh(geometry, material, books.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const sizes = [[0.235, 0.034, 0.168], [0.225, 0.028, 0.158], [0.215, 0.036, 0.16], [0.2, 0.024, 0.15], [0.19, 0.03, 0.142], [0.18, 0.02, 0.135]];
    let y = DESK.top;
    const o = new Object3D();
    const placements = books.map((b, i) => {
      const [w, h, d] = sizes[i % sizes.length];
      const p = { x: SPOTS.books[0] + Math.sin(i * 3.1) * 0.01, y: y + h / 2, z: SPOTS.books[2] + Math.cos(i * 2.3) * 0.008, rot: Math.sin(i * 1.7) * 0.09, size: [w, h, d] };
      y += h;
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.rot, 0);
      o.scale.set(w, h, d);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, new Color(b.color));
      return p;
    });
    return { mesh, atlas: { tex, paint }, placements };
  }, [books]);

  useEffect(() => {
    desk.books = { mesh, books, placements };
    document.fonts?.ready.then(() => { atlas.paint(); atlas.tex.needsUpdate = true; });
  }, [mesh, books, placements, atlas]);

  // The picked book slides out of the stack, toward you.
  const slide = useRef(placements.map(() => 0));
  const o = useMemo(() => new Object3D(), []);
  useFrame((_, dt) => {
    const picked = useDesk.getState().book;
    let moved = false;
    placements.forEach((p, i) => {
      const want = picked === i ? 1 : 0;
      const k = slide.current[i];
      if (Math.abs(want - k) < 0.001) return;
      slide.current[i] = k + (want - k) * Math.min(1, dt * 7);
      const e = slide.current[i];
      o.position.set(p.x + Math.sin(p.rot) * 0.11 * e, p.y, p.z + Math.cos(p.rot) * 0.11 * e);
      o.rotation.set(0, p.rot + e * 0.12, 0);
      o.scale.set(...p.size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      moved = true;
    });
    if (moved) mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <primitive object={mesh} onClick={(e) => {
      if (e.instanceId === undefined || e.delta > 6) return;
      e.stopPropagation();
      const current = useDesk.getState().book;
      desk.activate('books', { book: current === e.instanceId ? null : e.instanceId });
    }} />
  );
}
