/* The lamp's shadow map, re-rendered only when something that casts a shadow
   (or the lamp itself) has moved. Most of the desk never moves, so on most
   frames this skips a whole pass of ~70 draw calls.

   Change detection is a weighted sum over the world matrices of the casters
   inside the light's shadow frustum, compared exactly: a static object
   produces bit-identical matrices every frame, and anything that moves,
   scales, hides, re-instances, or enters or leaves the beam changes it. Things
   that move outside the beam (the clock's hands, the sub bobbing on the
   shelf) don't count. Matrices are read before this frame's render, so the
   shadow trails a moving object by one frame. */
const weights = [1.31, 2.17, 3.07, 0.71, 1.13, 1.79, 0.53, 0.91, 1.41];
const slots = [12, 13, 14, 0, 1, 2, 4, 8, 9];

function sum(matrix, k) {
  const e = matrix.elements;
  let s = 0;
  for (let i = 0; i < slots.length; i++) s += e[slots[i]] * weights[i];
  return s * ((k % 89) + 1);
}

export function createShadowCache(light) {
  let casters = [];
  let last = NaN;
  let frame = 0;
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  return function update(scene) {
    // Props come and go (physics, cards in hand): look for casters every second.
    if (frame++ % 60 === 0) {
      casters = [];
      scene.traverseVisible((o) => { if (o.castShadow && (o.isMesh || o.isPoints)) casters.push(o); });
    }
    let h = light.shadow.mapSize.x + (light.castShadow ? 0.5 : 0);
    h += sum(light.matrixWorld, 1) + sum(light.target.matrixWorld, 2);
    const frustum = light.shadow.getFrustum();
    for (let i = 0; i < casters.length; i++) {
      const o = casters[i];
      if (!o.visible || !frustum.intersectsObject(o)) continue;
      h += sum(o.matrixWorld, i + 3) + (i + 1) * 0.37;
      if (o.isInstancedMesh) h += o.instanceMatrix.version * 1e-3 * (i + 7) + o.count;
    }
    if (h !== last) {
      light.shadow.needsUpdate = true;
      last = h;
    }
  };
}
