import { BackSide, DoubleSide, FrontSide, HalfFloatType, MeshDepthMaterial, WebGLRenderTarget } from 'three';

/* Shader warm-up. Drawing a material for the first time links its program on
   the spot, and three then reads the link log, which waits for it: about
   300ms per material on Windows (D3D11), one after another. Instead, issue
   the programs without drawing anything; with KHR_parallel_shader_compile
   they link on the driver's worker threads, and programsReady() polls them
   without blocking. The scene stays out of the render loop until they're done.

   Issuing is paced: a few programs linking at a time, object by object,
   yielding in between. Issuing ~100 at once blocks the main thread for
   seconds (building each shader's source is itself 15-30ms while the driver
   is busy compiling, and the GPU process's command queue fills up). Asking
   whether a program has linked is a round trip that waits behind everything
   still queued in the GPU process, so it's asked only once a fence, which
   can be polled without blocking, shows the queue is empty.

   Each material needs one program per output: the canvas (tone mapped, sRGB)
   or the effect composer's buffer (linear, no tone mapping). Shadow casters
   also need the depth program the lamp's shadow pass draws them with. */
const IN_FLIGHT = 4;
const SLICE = 8; // ms of issuing before yielding, when nothing new was linked
const LINK_TIMEOUT = 8000;
const WARM_TIMEOUT = 30000;

let offscreen = null;
const depthStandIns = new Map();
const flipped = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };

/* A depth material set up the way three's shadow pass sets up its own for this
   caster (WebGLShadowMap's getDepthMaterial, PCF shadows), so it compiles to the
   same program. Kept until the desk is disposed: a program is deleted once no
   material uses it, and the shadow pass only picks these up on its first draw. */
function depthStandIn(material) {
  let depth = depthStandIns.get(material);
  if (!depth) {
    depth = new MeshDepthMaterial();
    depthStandIns.set(material, depth);
  }
  depth.side = material.shadowSide ?? flipped[material.side];
  depth.alphaMap = material.alphaMap;
  depth.alphaTest = material.alphaToCoverage ? 0.5 : material.alphaTest;
  depth.map = material.map;
  depth.displacementMap = material.displacementMap;
  depth.displacementScale = material.displacementScale;
  depth.clipShadows = material.clipShadows;
  depth.clippingPlanes = material.clippingPlanes;
  depth.wireframe = material.wireframe;
  return depth;
}

const drawable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A lost context never signals an existing fence. Check it and the deadline
// before each poll so shader preparation cannot leave the desk held forever.
function canContinue(gl, alive, deadline) {
  if (!alive()) return false;
  if (gl.getContext().isContextLost()) throw new Error('Shader preparation interrupted by WebGL context loss.');
  if (performance.now() >= deadline) throw new Error('Shader preparation timed out.');
  return true;
}

/* Resolves once the GPU process has worked through everything issued so far.
   A fence's status only updates between tasks, so polling it never waits. */
async function caughtUp(gl, alive, deadline) {
  if (!canContinue(gl, alive, deadline)) return false;
  const context = gl.getContext();
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) throw new Error('Could not create a shader preparation fence.');
  try {
    context.flush();
    while (canContinue(gl, alive, deadline)) {
      const status = context.getSyncParameter(fence, context.SYNC_STATUS);
      if (status === context.SIGNALED) return true;
      if (status === null) throw new Error('Shader preparation fence became unavailable.');
      await pause(8);
    }
    return false;
  } finally {
    context.deleteSync(fence);
  }
}

/* Drops the programs that have linked; returns how many are still linking. */
function stillLinking(pending) {
  for (let i = pending.length - 1; i >= 0; i--) if (pending[i].isReady()) pending.splice(i, 1);
  return pending.length;
}
const idleSlot = () => new Promise((resolve) => {
  if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 1000 });
  else setTimeout(resolve, 50);
});

/* Compile one object for one output, as if it were drawn now. */
function compileObject(gl, scene, camera, object, target, material) {
  const visible = scene.visible;
  const previousTarget = gl.getRenderTarget();
  const own = object.material;
  // compile() gathers lights from visible objects only.
  try {
    scene.visible = true;
    gl.setRenderTarget(target);
    if (material) object.material = material;
    gl.compile(object, camera, scene);
  } finally {
    object.material = own;
    scene.visible = visible;
    gl.setRenderTarget(previousTarget);
  }
}

/* Issue every program the scene needs for one output. Resolves once all are
   issued, not linked: wait on programsReady() for that. `idle` paces it for
   while the desk is in use: each new program waits for an idle moment. */
export async function warmPrograms(gl, scene, camera, { composer, alive = () => true, idle = false, ms = WARM_TIMEOUT }) {
  const deadline = performance.now() + ms;
  if (!canContinue(gl, alive, deadline)) return false;
  offscreen ||= new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const objects = [];
  let shadows = false;
  scene.traverse((o) => { if (drawable(o) && o.material) objects.push(o); });
  // Shadows come from lights that are on and visible; point lights would draw
  // with distance materials, and the desk has none that cast.
  const visible = scene.visible;
  const casters = new Set();
  try {
    scene.visible = true;
    scene.traverseVisible((o) => {
      if (o.isLight && o.castShadow && !o.isPointLight) shadows = true;
      if (o.castShadow && drawable(o) && !o.customDepthMaterial && o.material?.visible && !Array.isArray(o.material)) casters.add(o);
    });
  } finally {
    scene.visible = visible;
  }
  const useShadows = shadows && gl.shadowMap.enabled;

  const pending = [];
  let sliceStart = performance.now();
  for (const object of objects) {
    if (!canContinue(gl, alive, deadline)) return false;
    const before = gl.info.programs.length;
    compileObject(gl, scene, camera, object, composer ? offscreen : null);
    // The shadow map is a render target too.
    if (useShadows && casters.has(object)) compileObject(gl, scene, camera, object, offscreen, depthStandIn(object.material));
    const created = gl.info.programs.length - before;
    if (created > 0) pending.push(...gl.info.programs.slice(-created));
    if (pending.length >= IN_FLIGHT) {
      const linkDeadline = Math.min(deadline, performance.now() + LINK_TIMEOUT);
      if (!await caughtUp(gl, alive, linkDeadline)) return false;
      while (canContinue(gl, alive, linkDeadline)) {
        if (stillLinking(pending) < IN_FLIGHT) break;
        await pause(16);
      }
      if (!alive()) return false;
      sliceStart = performance.now();
    } else if (created > 0 || performance.now() - sliceStart > SLICE) {
      await (idle ? idleSlot() : pause(0));
      sliceStart = performance.now();
    }
  }
  return canContinue(gl, alive, deadline);
}

/* Whether every program has linked. Only cheap to ask once the GPU process
   has caught up (see caughtUp), so callers poll it after warmPrograms(). */
export const programsReady = (gl) => !gl.getContext().isContextLost() && gl.info.programs.every((program) => program.isReady());

/* Resolves true when linked, false when cancelled; rejects on timeout or
   context loss so callers can release their held frame and use a fallback. */
export async function programsLinked(gl, { alive = () => true, ms = LINK_TIMEOUT } = {}) {
  const deadline = performance.now() + ms;
  if (!await caughtUp(gl, alive, deadline)) return false;
  while (canContinue(gl, alive, deadline)) {
    if (programsReady(gl)) return true;
    await pause(30);
  }
  return false;
}

export function disposeWarm() {
  offscreen?.dispose();
  offscreen = null;
  depthStandIns.forEach((depth) => depth.dispose());
  depthStandIns.clear();
}
