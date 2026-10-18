/* Real input regressions for the animated keyboard, lamp, and tabletop toys.
   node scripts/desk-mechanics-test.mjs [--url http://127.0.0.1:5199] [--out <dir>]
   Requires a dev server for geometry inspection. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const option = (name, fallback) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
const url = option('--url', 'http://127.0.0.1:5199');
const output = option('--out', 'shots/desk-mechanics');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
const pause = (ms) => page.waitForTimeout(ms);
const ready = () => page.waitForFunction(() => window.__desk?.idle(), null, { timeout: 60000 });
const modules = {};
page.on('request', (request) => {
  const path = new URL(request.url()).pathname;
  if (path === '/src/three/store.js') modules.store = request.url();
  if (path === '/node_modules/.vite/deps/three.js') modules.three = request.url();
});

try {
  await page.goto(`${url}/?view=3d`, { waitUntil: 'domcontentloaded' });
  await ready();
  await page.evaluate(async (modules) => {
    // Reuse Vite's exact module URLs, including HMR/dependency timestamps.
    // An unversioned import can create a second, empty desk store.
    const { desk, useDesk } = await import(modules.store);
    const THREE = await import(modules.three);
    const { ROWS } = await import('/src/three/scene/keymap.js');
    const index = ROWS.flat().filter(([label]) => label !== null).findIndex(([, , code]) => code === 'KeyA');
    const key = desk.scene.getObjectByName('keyboard-keys');
    const project = (v) => {
      v.project(desk.camera);
      const rect = desk.gl.domElement.getBoundingClientRect();
      return { x: rect.left + (v.x + 1) * rect.width / 2, y: rect.top + (1 - v.y) * rect.height / 2 };
    };
    window.__mechanics = { desk, useDesk, THREE, index, key, project };
    useDesk.setState({ qualityMode: 'low', quality: 'low' });
  }, modules);
  await ready();

  // A real quick DOM key tap must still get a full rendered stroke.
  await page.evaluate(() => window.__mechanics.desk.focus('keyboard'));
  await ready();
  const keyRest = await page.evaluate(() => {
    const m = window.__mechanics;
    m.samples = [];
    m.sampleKeys = true;
    const sample = () => {
      m.samples.push(m.key.instanceMatrix.array[m.index * 16 + 13]);
      if (m.sampleKeys) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    return m.key.instanceMatrix.array[m.index * 16 + 13];
  });
  await page.keyboard.press('a');
  await pause(500);
  const tap = await page.evaluate(() => {
    const m = window.__mechanics;
    return { minimum: Math.min(...m.samples), current: m.key.instanceMatrix.array[m.index * 16 + 13] };
  });
  assert.ok(keyRest - tap.minimum > 0.0025, `Quick tap travel: ${keyRest - tap.minimum}`);
  assert.ok(Math.abs(keyRest - tap.current) < 0.0001, 'Key returns to rest after a tap');
  await page.keyboard.down('a');
  await pause(300);
  const held = await page.evaluate(() => {
    const m = window.__mechanics;
    return m.key.instanceMatrix.array[m.index * 16 + 13];
  });
  assert.ok(keyRest - held > 0.003, 'Held key stays down');
  await page.keyboard.up('a');
  await pause(500);
  await page.evaluate(() => { window.__mechanics.sampleKeys = false; });
  console.log('keyboard', JSON.stringify({ quickTapTravelMm: (keyRest - tap.minimum) * 1000, heldTravelMm: (keyRest - held) * 1000 }));

  // Move the same grabbed shade point with real pointer movement.
  await page.evaluate(() => { window.__mechanics.desk.back(); document.activeElement?.blur(); });
  await ready();
  await pause(300);
  const shadeAt = await page.evaluate(() => {
    const m = window.__mechanics;
    m.shade = m.desk.scene.getObjectByName('lamp').children[1].children[0].children[1].children[1];
    const center = new m.THREE.Box3().setFromObject(m.shade.children[0]).getCenter(new m.THREE.Vector3());
    const screen = m.project(center.clone());
    const ndc = center.project(m.desk.camera);
    const ray = new m.THREE.Raycaster();
    ray.setFromCamera(ndc, m.desk.camera);
    const hit = ray.intersectObject(m.shade.children[0], true)[0];
    if (!hit) throw new Error('Shade is not raycastable at its center');
    m.shadePoint = m.shade.worldToLocal(hit.point.clone());
    return { ...screen, lamp: m.useDesk.getState().lamp, pose: m.useDesk.getState().lampPose };
  });
  await page.mouse.move(shadeAt.x, shadeAt.y);
  await pause(100);
  await page.mouse.down();
  await page.mouse.move(shadeAt.x + 18, shadeAt.y + 12, { steps: 12 });
  await pause(150);
  await page.mouse.up();
  await pause(300);
  const dragged = await page.evaluate(() => {
    const m = window.__mechanics;
    return { ...m.project(m.shade.localToWorld(m.shadePoint.clone())), lamp: m.useDesk.getState().lamp, pose: m.useDesk.getState().lampPose };
  });
  assert.equal(dragged.lamp, shadeAt.lamp, 'Dragging must not switch the lamp');
  assert.ok(dragged.x > shadeAt.x + 2 && dragged.y > shadeAt.y + 2, `Shade follows right/down drag: ${JSON.stringify({ shadeAt, dragged })}`);
  const clickAt = await page.evaluate(() => {
    const m = window.__mechanics;
    return m.project(new m.THREE.Box3().setFromObject(m.shade.children[0]).getCenter(new m.THREE.Vector3()));
  });
  await page.mouse.click(clickAt.x, clickAt.y);
  await pause(100);
  assert.notEqual(await page.evaluate(() => window.__desk.state.lamp), shadeAt.lamp, 'Plain click switches the lamp');
  await page.mouse.click(clickAt.x, clickAt.y);
  console.log('lamp', JSON.stringify({ movedRightPx: dragged.x - shadeAt.x, movedDownPx: dragged.y - shadeAt.y, pose: dragged.pose }));

  // Loading physics for paper leaves the two untouched cans at rest.
  const cans = () => page.evaluate(() => {
    const m = window.__mechanics;
    return m.desk.toys.list.filter((toy) => toy.sound === 'can').map((toy) => {
      const p = toy.object.getWorldPosition(new m.THREE.Vector3());
      const q = toy.object.getWorldQuaternion(new m.THREE.Quaternion());
      return [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
    });
  });
  const before = await cans();
  await page.evaluate(() => window.__desk.tear());
  await page.waitForFunction(() => window.__desk.state.physics);
  await pause(4000);
  const after = await cans();
  const untouchedDelta = Math.max(...before.flat().map((v, i) => Math.abs(v - after.flat()[i])));
  assert.ok(untouchedDelta < 0.00001, `Untouched cans moved after paper interaction: ${untouchedDelta}`);

  // Click a can with the pointer, then compare its late settled poses.
  const canAt = await page.evaluate(() => {
    const m = window.__mechanics;
    const toy = m.desk.toys.list.find((t) => t.id === 'can-a');
    return m.project(toy.object.localToWorld(new m.THREE.Vector3(0, 0.065, 0)));
  });
  await page.mouse.click(canAt.x, canAt.y);
  await pause(120);
  const nudged = await cans();
  const nudgeDelta = Math.max(...after[0].map((v, i) => Math.abs(v - nudged[0][i])));
  assert.ok(nudgeDelta > 0.001, 'Clicking the can wakes it and produces a visible nudge');
  await pause(7000);
  const settleA = await cans();
  await pause(1500);
  const settleB = await cans();
  const settledDelta = Math.max(...settleA.flat().map((v, i) => Math.abs(v - settleB.flat()[i])));
  assert.ok(settledDelta < 0.0001, `Cans continue moving after settling: ${settledDelta}`);
  console.log('cans', JSON.stringify({ untouchedDelta, nudgeDelta, settledDelta, final: settleB }));
  await page.screenshot({ path: `${output}/completed.png` });
  assert.deepEqual(errors, [], 'Browser console/runtime errors');
  console.log('PASS: keyboard, lamp, cans; no console errors');
} catch (error) {
  await page.screenshot({ path: `${output}/failed.png` }).catch(() => {});
  console.error(error);
  console.error('browser errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
