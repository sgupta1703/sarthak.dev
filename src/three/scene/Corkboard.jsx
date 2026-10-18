import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, CanvasTexture, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOM, SPOTS } from '../config';
import { box, cyl, mergeByMaterial, part, sphere } from './geometry';
import { cork, wood } from '../materials/library';
import { procedural } from '../materials/procedural';
import { CARD_COLS, CARD_PX, CARD_ROWS, PINNED, drawCardAtlas } from './screens/cards';
import { desk, useDesk } from '../store';
import { accentColor } from '../theme';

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
      // Rounded: an interpolated 4.0 can arrive as 3.99999 and pick the wrong cell.
      float cell = floor(vCard + 0.5);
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
  return PINNED.map((p, i) => {
    const [x, y] = spots[i % spots.length];
    return { id: p.id, index: i, x, y, rot: Math.sin(i * 12.9898) * 0.06 };
  });
}

export default function Corkboard() {
  const cards = useMemo(layout, []);
  const focused = useDesk((s) => s.focus === 'corkboard' && s.phase === 'ready' && !s.paletteOpen);
  const selected = useDesk((s) => s.card);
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
    mesh.name = 'corkboard:cards';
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
    pins.name = 'corkboard:pins';
    pins.castShadow = true;
    const colors = ['#e2483d', '#f2c94c', '#3d8bd9', '#4aa772', '#e2483d', '#9b6ad6', '#f2c94c', '#3d8bd9'];
    // Through the coloured band at the top, clear of the title.
    cards.forEach((c, i) => {
      const a = c.rot;
      o.position.set(x + c.x - Math.sin(a) * CARD[1] * 0.46, y + c.y + Math.cos(a) * CARD[1] * 0.46, z + 0.008);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      pins.setMatrixAt(i, o.matrix);
      pins.setColorAt(i, new Color(colors[i % colors.length]));
    });
    return { board, mesh, pins, material };
  }, [cards]);

  // One small outline follows the hovered instance; cloning the instanced
  // mesh would light up every project on the board at once.
  const cardHover = useMemo(() => {
    const border = 0.0018;
    const w = CARD[0] + border * 2;
    const h = CARD[1] + border * 2;
    const pieces = [
      new PlaneGeometry(w, border).translate(0, (h - border) / 2, 0),
      new PlaneGeometry(w, border).translate(0, -(h - border) / 2, 0),
      new PlaneGeometry(border, h - border * 2).translate((w - border) / 2, 0, 0),
      new PlaneGeometry(border, h - border * 2).translate(-(w - border) / 2, 0, 0),
    ];
    const geometry = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    const outline = new Mesh(geometry, new MeshBasicMaterial({ color: accentColor(), toneMapped: false, depthWrite: false }));
    outline.name = 'corkboard:card-hover';
    outline.visible = false;
    outline.matrixAutoUpdate = false;
    outline.userData.noMeasure = true;
    outline.userData.noRaycast = true;
    outline.raycast = () => {};
    return outline;
  }, []);

  useEffect(() => {
    cardHover.visible = false;
    if (focused && useDesk.getState().hovered === 'corkboard') useDesk.setState({ hovered: null });
    document.body.style.cursor = '';
  }, [focused, selected, cardHover]);

  useEffect(() => () => { cardHover.geometry.dispose(); cardHover.material.dispose(); }, [cardHover]);

  const hoverCard = (e) => {
    if (!focused || e.instanceId === undefined) return;
    e.stopPropagation();
    const index = e.instanceId;
    if (!cards[index] || cards[index].id === useDesk.getState().card) {
      cardHover.visible = false;
      document.body.style.cursor = '';
      return;
    }
    cardHover.matrix.copy(cards[index].matrix);
    cardHover.matrix.elements[14] += 0.001;
    cardHover.matrixWorldNeedsUpdate = true;
    cardHover.visible = true;
    document.body.style.cursor = 'pointer';
  };
  const leaveCard = (e) => {
    if (!focused) return;
    e.stopPropagation();
    cardHover.visible = false;
    document.body.style.cursor = '';
  };
  const pickCard = (e) => {
    if (e.instanceId === undefined || e.delta > 6 || useDesk.getState().paletteOpen) return;
    e.stopPropagation();
    cardHover.visible = false;
    desk.activate('corkboard', { card: cards[e.instanceId].id });
  };

  // The card in hand: a twin of the pinned one that flies to the camera and turns over.
  const flyer = useMemo(() => {
    const g = new PlaneGeometry(CARD[0], CARD[1]);
    g.setAttribute('aCard', new BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    const m = new Mesh(g, material);
    m.visible = false;
    m.renderOrder = 6;
    return m;
  }, [material]);
  const camera = useThree((st) => st.camera);
  const fly = useRef({ id: null, k: 0, index: -1 });
  const tmp = useMemo(() => ({ m: new Matrix4(), p: new Vector3(), q: new Quaternion(), s: new Vector3(), to: new Vector3(), tq: new Quaternion(), fwd: new Vector3(), right: new Vector3(), flip: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI), hidden: new Matrix4().makeScale(0, 0, 0), up: new Vector3() }), []);

  useEffect(() => {
    desk.cards = { mesh, pins, cards, material, size: CARD };
    document.fonts?.ready.then(() => {
      drawCardAtlas(material.userData.dkUniforms.uAtlas.value.image);
      material.userData.dkUniforms.uAtlas.value.needsUpdate = true;
    });
  }, [mesh, pins, cards, material]);

  useFrame((_, dt) => {
    const want = useDesk.getState().card;
    const f = fly.current;
    if (want && want !== f.id && cards.some((c) => c.id === want)) {
      if (f.index >= 0) mesh.setMatrixAt(f.index, cards[f.index].matrix);
      f.id = want;
      f.index = cards.findIndex((c) => c.id === want);
      f.k = 0;
      flyer.geometry.attributes.aCard.array.fill(cards[f.index].index);
      flyer.geometry.attributes.aCard.needsUpdate = true;
      mesh.setMatrixAt(f.index, tmp.hidden);
      mesh.instanceMatrix.needsUpdate = true;
      flyer.visible = true;
      desk.sfx?.paper?.();
    }
    if (f.index < 0) return;
    const target = want === f.id ? 1 : 0;
    f.k += (target - f.k) * Math.min(1, dt * (useDesk.getState().reducedMotion ? 30 : 4));
    const e = f.k * f.k * (3 - 2 * f.k);
    // From its pin on the board to just left of the view's centre, flipped.
    cards[f.index].matrix.decompose(tmp.p, tmp.q, tmp.s);
    camera.getWorldDirection(tmp.fwd);
    tmp.right.crossVectors(tmp.fwd, camera.up).normalize();
    const wide = camera.aspect > 1.2;
    tmp.to.copy(camera.position).addScaledVector(tmp.fwd, wide ? 0.3 : 0.42).addScaledVector(tmp.right, wide ? -0.05 : 0);
    if (!wide) tmp.to.addScaledVector(tmp.up.copy(camera.up).applyQuaternion(camera.quaternion), 0.075);
    tmp.tq.copy(camera.quaternion).multiply(tmp.flip);
    flyer.position.lerpVectors(tmp.p, tmp.to, e);
    flyer.position.z += Math.sin(e * Math.PI) * 0.06;
    flyer.quaternion.slerpQuaternions(tmp.q, tmp.tq, e);
    flyer.scale.setScalar(1);
    if (want) desk.held = flyer.position;
    if (target === 0 && f.k < 0.01) {
      flyer.visible = false;
      mesh.setMatrixAt(f.index, cards[f.index].matrix);
      mesh.instanceMatrix.needsUpdate = true;
      f.index = -1;
      f.id = null;
    }
  });

  return (
    <group>
      <primitive object={board} />
      <primitive object={mesh} onPointerOver={hoverCard} onPointerMove={hoverCard} onPointerOut={leaveCard} onClick={pickCard} />
      <primitive object={pins} onPointerOver={hoverCard} onPointerMove={hoverCard} onPointerOut={leaveCard} onClick={pickCard} />
      <primitive object={cardHover} />
      <primitive object={flyer} />
    </group>
  );
}
