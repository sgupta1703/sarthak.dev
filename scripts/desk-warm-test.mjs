/* Shader scheduler regressions, without a browser or GPU:
   node --test scripts/desk-warm-test.mjs */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene, SpotLight } from 'three';
import { disposeWarm, programsLinked, programsReady, warmPrograms } from '../src/three/systems/warm.js';

function renderer({ signaled = true, linked = true, failDepth = false } = {}) {
  const state = { lost: false, polls: 0, deletes: 0, fences: 0, links: 0, compiles: 0, target: { original: true } };
  const context = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
    isContextLost: () => state.lost,
    fenceSync() { state.fences++; return {}; },
    flush() {},
    getSyncParameter() { state.polls++; return signaled ? this.SIGNALED : 0; },
    deleteSync() { state.deletes++; },
  };
  const program = () => ({ isReady() { state.links++; return linked; } });
  const gl = {
    info: { programs: [] }, shadowMap: { enabled: true },
    getContext: () => context,
    getRenderTarget: () => state.target,
    setRenderTarget(target) { state.target = target; },
    compile(object) {
      state.compiles++;
      if (failDepth && object.material.isMeshDepthMaterial) throw new Error('compile failed');
      this.info.programs.push(program());
    },
  };
  return { gl, state, program };
}

function scene(count, shadow = false) {
  const root = new Scene();
  root.visible = false;
  for (let i = 0; i < count; i++) {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    mesh.castShadow = shadow;
    root.add(mesh);
  }
  if (shadow) {
    const light = new SpotLight();
    light.castShadow = true;
    root.add(light);
  }
  return root;
}

after(disposeWarm);

test('issues and links all programs while restoring scene/output state', { timeout: 1000 }, async () => {
  const { gl, state } = renderer();
  const root = scene(6);
  const original = state.target;
  assert.equal(await warmPrograms(gl, root, {}, { composer: true, ms: 250 }), true);
  assert.equal(await programsLinked(gl, { ms: 250 }), true);
  assert.equal(state.compiles, 6);
  assert.equal(state.target, original);
  assert.equal(root.visible, false);
  assert.equal(state.fences, state.deletes);
});

test('a stalled fence times out before asking the driver for link status', { timeout: 1000 }, async () => {
  const { gl, state, program } = renderer({ signaled: false });
  gl.info.programs.push(program());
  await assert.rejects(programsLinked(gl, { ms: 25 }), /timed out/);
  assert.equal(state.links, 0);
  assert.equal(state.deletes, 1);
});

test('a stalled linker times out after the fence completes', { timeout: 1000 }, async () => {
  const { gl, state, program } = renderer({ linked: false });
  gl.info.programs.push(program());
  await assert.rejects(programsLinked(gl, { ms: 25 }), /timed out/);
  assert.ok(state.links > 0);
  assert.equal(state.deletes, 1);
});

test('issuing stops when either the batch fence or linker stalls', { timeout: 1000 }, async () => {
  for (const options of [{ signaled: false }, { linked: false }]) {
    const { gl, state } = renderer(options);
    await assert.rejects(warmPrograms(gl, scene(6), {}, { composer: true, ms: 150 }), /timed out/);
    assert.equal(state.compiles, 4);
    assert.equal(state.deletes, 1);
  }
});

test('context loss during a fence wait rejects and releases the fence', { timeout: 1000 }, async () => {
  const { gl, state } = renderer({ signaled: false });
  const timer = setTimeout(() => { state.lost = true; }, 8);
  try {
    await assert.rejects(programsLinked(gl, { ms: 500 }), /context loss/);
    assert.equal(state.deletes, 1);
    assert.equal(programsReady(gl), false);
  } finally { clearTimeout(timer); }
});

test('cancelling a fence wait stops polling without reporting a failure', { timeout: 1000 }, async () => {
  const { gl, state } = renderer({ signaled: false });
  let alive = true;
  const timer = setTimeout(() => { alive = false; }, 8);
  try {
    assert.equal(await programsLinked(gl, { alive: () => alive, ms: 500 }), false);
    assert.equal(state.deletes, 1);
    const polls = state.polls;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(state.polls, polls);
  } finally { clearTimeout(timer); }
});

test('cancelling while a batch links prevents further compilation', { timeout: 1000 }, async () => {
  const { gl, state } = renderer({ linked: false });
  let alive = true;
  const timer = setInterval(() => { if (state.compiles === 4) alive = false; }, 8);
  try {
    assert.equal(await warmPrograms(gl, scene(6), {}, { composer: false, alive: () => alive, ms: 500 }), false);
    assert.equal(state.compiles, 4);
    assert.equal(state.deletes, 1);
  } finally { clearInterval(timer); }
});

test('an already cancelled operation neither creates a fence nor compiles', async () => {
  const { gl, state } = renderer();
  const alive = () => false;
  assert.equal(await warmPrograms(gl, scene(1), {}, { composer: false, alive }), false);
  assert.equal(await programsLinked(gl, { alive }), false);
  assert.equal(state.compiles, 0);
  assert.equal(state.fences, 0);
});

test('compile failures restore the caster material, scene visibility and output', async () => {
  const { gl, state } = renderer({ failDepth: true });
  const root = scene(1, true);
  const material = root.children[0].material;
  const target = state.target;
  await assert.rejects(warmPrograms(gl, root, {}, { composer: true }), /compile failed/);
  assert.equal(root.children[0].material, material);
  assert.equal(root.visible, false);
  assert.equal(state.target, target);
});
