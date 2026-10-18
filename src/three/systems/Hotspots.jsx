import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Box3, InstancedMesh, Mesh, Vector3 } from 'three';
import { rimMaterial } from '../materials/rim';
import { desk, useDesk } from '../store';
import { hotspots } from './hotspotRegistry';

/* Every object you can click. Registers where its label should float,
   lights a rim on hover, and hands clicks to desk.activate. Children may stop propagation to take a click
   themselves (the screen, a card, a book, the lamp's head). */
const box = new Box3();
const part = new Box3();
const size = new Vector3();

export function Hotspot({ id, children, anchorOffset = [0, 0.03, 0], onActivate }) {
  const group = useRef();
  // Focused boards delegate feedback to individual cards. The screen likewise
  // keeps its terminal clear when focused, including stale overview hovers.
  const hovered = useDesk((s) => s.hovered === id && !(s.focus === id && (id === 'monitor' || id === 'corkboard')));

  useLayoutEffect(() => {
    const g = group.current;
    const measure = () => {
      g.updateWorldMatrix(true, true);
      // Only solid parts count: not glows, light cones, dust or steam.
      box.makeEmpty();
      g.traverse((o) => {
        if (!(o.isMesh || o.isPoints) || o.userData.noMeasure || !o.visible) return;
        if (o.material?.blending === AdditiveBlending || o.material?.transparent && o.material?.depthWrite === false) return;
        // Instanced meshes: bounds over every instance, not the unit shape.
        if (o.isInstancedMesh) { o.computeBoundingBox(); part.copy(o.boundingBox); }
        else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); part.copy(o.geometry.boundingBox); }
        part.applyMatrix4(o.matrixWorld);
        box.union(part);
      });
      if (box.isEmpty()) return null;
      const center = box.getCenter(new Vector3());
      const anchor = center.clone();
      box.getSize(size);
      anchor.y += size.y / 2;
      anchor.add(new Vector3(...anchorOffset));
      return { anchor, center, radius: size.length() / 2 };
    };
    // Light and dust don't catch the pointer: the lamp's cone spans half the
    // desk and would otherwise steal clicks meant for whatever is under it.
    g.traverse((o) => {
      if (o.isPoints || o.material?.blending === AdditiveBlending || o.userData.noRaycast) o.raycast = () => {};
    });
    const entry = { id, group: g, measure, ...measure() };
    hotspots.set(id, entry);
    // Models arrive asynchronously; measure again once they're in.
    const t = setTimeout(() => Object.assign(entry, measure()), 1500);
    return () => { clearTimeout(t); if (hotspots.get(id) === entry) hotspots.delete(id); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hover: give every solid mesh a rim twin that shares its geometry.
  useEffect(() => {
    if (!hovered) return undefined;
    const material = rimMaterial();
    const added = [];
    group.current.traverse((o) => {
      if (!o.isMesh || o.userData.rim || o.userData.noMeasure || !o.visible) return;
      if (o.material?.blending === AdditiveBlending || (o.material?.transparent && o.material?.depthWrite === false)) return;
      const rim = o.isInstancedMesh ? new InstancedMesh(o.geometry, material, o.count) : new Mesh(o.geometry, material);
      if (o.isInstancedMesh) rim.instanceMatrix = o.instanceMatrix;
      rim.userData.rim = true;
      rim.raycast = () => {};
      rim.renderOrder = 9;
      rim.frustumCulled = o.frustumCulled;
      added.push([o, rim]);
    });
    for (const [o, rim] of added) o.add(rim);
    material.uniforms.uStrength.value = 0;
    return () => { for (const [o, rim] of added) o.remove(rim); };
  }, [hovered]);

  useFrame((_, dt) => {
    if (!hovered) return;
    const u = rimMaterial().uniforms.uStrength;
    u.value += (1 - u.value) * Math.min(1, dt * 10);
  });

  const ready = () => {
    const s = useDesk.getState();
    return s.phase === 'ready' && !s.paletteOpen;
  };

  return (
    <group
      ref={group}
      name={`hotspot:${id}`}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!ready()) return;
        if (useDesk.getState().focus === id && (id === 'monitor' || id === 'corkboard')) {
          if (useDesk.getState().hovered === id) useDesk.setState({ hovered: null });
          document.body.style.cursor = '';
          return;
        }
        useDesk.setState({ hovered: id });
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        if (useDesk.getState().hovered === id) useDesk.setState({ hovered: null });
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!ready() || e.delta > 6) return;
        if (onActivate) onActivate(e); else desk.activate(id);
      }}
    >
      {children}
    </group>
  );
}
