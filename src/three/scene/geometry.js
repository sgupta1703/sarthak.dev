import {
  IcosahedronGeometry, BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh,
  Shape, ExtrudeGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, SphereGeometry, PlaneGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Small modeling kit for the desk: every builder returns a BufferGeometry in
   meters; `part()` places one with a material inside a Group. */

export const box = (w, h, d) => new BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = Math.min(w, h, d) * 0.15, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);
export const cyl = (rt, rb, h, seg = 24, open = false) => new CylinderGeometry(rt, rb, h, seg, 1, open);
export const sphere = (r, w = 20, h = 14) => new SphereGeometry(r, w, h);
export const torus = (r, tube, rs = 10, ts = 32, arc = Math.PI * 2) => new TorusGeometry(r, tube, rs, ts, arc);
export const plane = (w, h) => new PlaneGeometry(w, h);

/* Profile as [radius, y] pairs, revolved around y. */
export const lathe = (profile, seg = 40) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg);

/* A rounded-rectangle slab (phones, cards, bezels), extruded along z and centered. */
export function slab(w, h, depth, r, bevel = 0) {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2 + bevel);
  return g;
}

/* A tube along points (a cable, a rod bend). */
export function tube(points, radius, tubular = 48, radial = 8) {
  const curve = new CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new Vector3(...p))), false, 'catmullrom', 0.5);
  return new TubeGeometry(curve, tubular, radius, radial, false);
}

/* Points for a cable hanging between a and b, drooping by `droop` meters. */
export function sag(a, b, droop = 0.08, n = 8, floor = -Infinity) {
  const A = new Vector3(...a);
  const B = new Vector3(...b);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = A.clone().lerp(B, t);
    p.y = Math.max(floor, p.y - Math.sin(Math.PI * t) * droop);
    out.push(p);
  }
  return out;
}

/* Place geometry with a material: part(group, geo, mat, [x,y,z], [rx,ry,rz], scale). */
export function part(group, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  if (scale !== undefined) (Array.isArray(scale) ? mesh.scale.set(...scale) : mesh.scale.setScalar(scale));
  group.add(mesh);
  return mesh;
}

/* Bake a group of static meshes into one mesh per material: far fewer draw
   calls for the furniture and props that never move on their own. */
export function mergeByMaterial(root, { castShadow = false, receiveShadow = true } = {}) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.userData.keep) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new g.attributes.position.constructor(new Float32Array(count * 2), 2));
    }
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geometries: [], cast: false });
    const bucket = buckets.get(key);
    bucket.geometries.push(g);
    bucket.cast ||= o.castShadow || castShadow;
  });
  const out = new Group();
  for (const { material, geometries, cast } of buckets.values()) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receiveShadow;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  root.traverse((o) => {
    if (!o.isMesh || !o.userData.keep) return;
    const copy = o.clone();
    o.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
    out.add(copy);
  });
  return out;
}

/* A crumpled ball of paper: an icosphere pushed in and out at random. */
export function crumpledPaper(radius = 0.03, seed = 1) {
  const g = new IcosahedronGeometry(radius, 2);
  const p = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 140 + seed) * Math.sin(v.y * 160 + seed * 2) * Math.sin(v.z * 150 + seed * 3);
    v.multiplyScalar(1 + n * 0.22 + (Math.sin(i * 12.9898 + seed) * 0.5) * 0.12);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export const EMPTY = new BufferGeometry();
