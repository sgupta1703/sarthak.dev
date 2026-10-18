import { Box3, Vector3 } from 'three';

// Imported models can have off-center foliage and hidden scan geometry. Measure
// rendered vertices after rotation/scale so neither affects placement by guess.
export function visibleBounds(object) {
  object.updateWorldMatrix(true, true);
  const bounds = new Box3();
  const vertex = new Vector3();
  object.traverseVisible((child) => {
    if (!child.isMesh || !child.geometry?.attributes.position) return;
    for (let i = 0; i < child.geometry.attributes.position.count; i++) {
      child.getVertexPosition(i, vertex);
      bounds.expandByPoint(vertex.applyMatrix4(child.matrixWorld));
    }
  });
  return bounds;
}

// Run once on an unattached model. Keep its base on the supporting surface and
// move only as far as needed to leave foliage clear of the surrounding walls.
export function placeOnSurface(object, position, { left, right, back, clearance = 0.015 }) {
  object.position.fromArray(position);
  const bounds = visibleBounds(object);
  if (bounds.isEmpty()) return;
  const dx = Math.max(0, left + clearance - bounds.min.x)
    + Math.min(0, right - clearance - bounds.max.x);
  object.position.x += dx;
  object.position.y += position[1] - bounds.min.y;
  object.position.z += Math.max(0, back + clearance - bounds.min.z);
  object.updateWorldMatrix(false, true);
}
