import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PROJECTS } from '../../content/portfolio.js';
import { ROOM, SPOTS } from '../config';
import { box, cyl, mergeByMaterial, part, sphere } from './geometry';
import { cork, wood } from '../materials/library';
import { procedural } from '../materials/procedural';
import { CARD_COLS, CARD_PX, CARD_ROWS, drawCardAtlas } from './screens/cards';
import { desk } from '../store';

const BOARD = { w: 0.66, h: 0.46 };
const CARD = [0.127, 0.0762];

/* Front face samples its cell in the atlas's top half; the back face its
   twin in the bottom half, mirrored so it reads correctly when flipped. */
function cardMaterial(atlas) {
  const mat = new MeshStandardMaterial({ roughness: 0.88, side: DoubleSide });
  procedural(mat, {
    key: 'card',
    uniforms: { uAtlas: { value: atlas } },
    fragmentHead: 'varying float vCard;',
    pattern: `
      vec2 cuv = vDkPos.xy / vec2(${CARD[0].toFixed(4)}, ${CARD[1].toFixed(4)}) + 0.5;
      if (!gl_FrontFacing) cuv.x = 1.0 - cuv.x;
      float cell = vCard;
      vec2 at = vec2(mod(cell, ${CARD_COLS}.0) + cuv.x, floor(cell / ${CARD_COLS}.0) + (1.0 - cuv.y) + (gl_FrontFacing ? 0.0 : ${CARD_ROWS}.0));
      at /= vec2(${CARD_COLS}.0, ${CARD_ROWS * 2}.0);
      vec3 face = texture2D(uAtlas, vec2(at.x, 1.0 - at.y)).rgb;`,
    color: 'diffuseColor.rgb = face;',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCard;\nvarying float vCard;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCard = aCard;');
  };
  return mat;
}

/* Where each card hangs: three on top, two and two below, slightly askew. */
function layout() {
  const spots = [[-0.2, 0.14], [0.0, 0.15], [0.205, 0.13], [-0.13, 0.0], [0.09, 0.005], [-0.2, -0.14], [0.02, -0.145], [0.215, -0.12]];
  return PROJECTS.map((p, i) => {
    const [x, y] = spots[i % spots.length];
    return { id: p.id, index: i, x, y, rot: Math.sin(i * 12.9898) * 0.06 };
  });
}

export default function Corkboard() {
  const cards = useMemo(layout, []);
  const { board, mesh, pins, material } = useMemo(() => {
    const g = new Group();
    const [x, y] = SPOTS.corkboard;
    const z = ROOM.back + 0.012;
    part(g, box(BOARD.w, BOARD.h, 0.012), cork(), [x, y, z]).receiveShadow = true;
    const frame = wood({ light: '#8a6440', dark: '#4a3220', axis: 'x', rings: 40 });
    const t = 0.022;
    part(g, box(BOARD.w + t * 2, t, 0.024), frame, [x, y + BOARD.h / 2 + t / 2, z + 0.004]);
    part(g, box(BOARD.w + t * 2, t, 0.024), frame, [x, y - BOARD.h / 2 - t / 2, z + 0.004]);
    part(g, box(t, BOARD.h, 0.024), frame, [x - BOARD.w / 2 - t / 2, y, z + 0.004]);
    part(g, box(t, BOARD.h, 0.024), frame, [x + BOARD.w / 2 + t / 2, y, z + 0.004]);
    const board = mergeByMaterial(g);

    const canvas = document.createElement('canvas');
    canvas.width = CARD_COLS * CARD_PX[0];
    canvas.height = CARD_ROWS * 2 * CARD_PX[1];
    drawCardAtlas(canvas);
    const atlas = new CanvasTexture(canvas);
    atlas.colorSpace = SRGBColorSpace;
    atlas.anisotropy = 8;
    const material = cardMaterial(atlas);
    const geometry = new PlaneGeometry(CARD[0], CARD[1]);
    geometry.setAttribute('aCard', new InstancedBufferAttribute(new Float32Array(cards.map((c) => c.index)), 1));
    const mesh = new InstancedMesh(geometry, material, cards.length);
    mesh.receiveShadow = true;
    const o = new Object3D();
    cards.forEach((c, i) => {
      o.position.set(x + c.x, y + c.y, z + 0.0075 + i * 0.0002);
      o.rotation.set(0, 0, c.rot);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      c.matrix = o.matrix.clone();
    });

    // Push pins: a colored head on a short needle, one per card.
    const pinGeo = mergeGeometries([sphere(0.006, 14, 10).scale(1, 1, 0.8).translate(0, 0, 0.012), cyl(0.0012, 0.0012, 0.012, 8).rotateX(Math.PI / 2).translate(0, 0, 0.004)]);
    const pins = new InstancedMesh(pinGeo, new MeshStandardMaterial({ roughness: 0.35 }), cards.length);
    pins.castShadow = true;
    const colors = ['#e2483d', '#f2c94c', '#3d8bd9', '#4aa772', '#e2483d', '#9b6ad6', '#f2c94c', '#3d8bd9'];
    cards.forEach((c, i) => {
      const a = c.rot;
      o.position.set(x + c.x - Math.sin(a) * CARD[1] * 0.4, y + c.y + Math.cos(a) * CARD[1] * 0.4, z + 0.008);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      pins.setMatrixAt(i, o.matrix);
      pins.setColorAt(i, new Color(colors[i % colors.length]));
    });
    return { board, mesh, pins, material };
  }, [cards]);

  useEffect(() => {
    desk.cards = { mesh, pins, cards, material, size: CARD };
    document.fonts?.ready.then(() => {
      drawCardAtlas(material.userData.dkUniforms.uAtlas.value.image);
      material.userData.dkUniforms.uAtlas.value.needsUpdate = true;
    });
  }, [mesh, pins, cards, material]);

  return (
    <group>
      <primitive object={board} />
      <primitive object={mesh} />
      <primitive object={pins} />
    </group>
  );
}
