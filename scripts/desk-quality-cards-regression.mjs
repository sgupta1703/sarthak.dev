/* Real pointer coverage for display controls and individual project cards.
   node scripts/desk-quality-cards-regression.mjs [--url http://127.0.0.1:5199]
   Requires a dev server for geometry inspection. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const option = (name, fallback) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
const url = option('--url', process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5199');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
let storeUrl;
const ready = (page) => page.waitForFunction(() => window.__desk?.idle(), null, { timeout: 60000 });
const clickQuality = async (page, label, mode) => {
  const text = page.locator('.desk-quality-options span').getByText(label, { exact: true });
  const bounds = await text.boundingBox();
  assert.ok(bounds, `${label} label is visible`);
  // Click exactly where a person clicks the rendered text, not .check().
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.waitForFunction((mode) => window.__desk.state.qualityMode === mode, mode);
  assert.equal(await page.getByRole('radio', { name: label, exact: true }).isChecked(), true);
  if (mode !== 'auto') assert.equal(await page.evaluate(() => window.__desk.state.quality), mode);
};
const project = (page, index) => page.evaluate(async ({ index, storeUrl }) => {
  const { desk } = await import(storeUrl);
  const mesh = desk.scene.getObjectByName('corkboard:cards');
  const matrix = mesh.matrix.clone();
  mesh.getMatrixAt(index, matrix);
  const point = mesh.position.clone().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld).project(desk.camera);
  return { x: (point.x + 1) * innerWidth / 2, y: (1 - point.y) * innerHeight / 2 };
}, { index, storeUrl });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // Match the running application's store, including Vite's HMR timestamp.
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/src/three/store.js') storeUrl = request.url();
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${url}/?view=3d&quality=high`);
  await ready(page);
  await page.getByRole('button', { name: 'Display settings' }).click();
  for (const [label, mode] of [['Low', 'low'], ['Medium', 'mid'], ['High', 'high'], ['Auto', 'auto'], ['High', 'high']]) {
    await clickQuality(page, label, mode);
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#desk-display-settings').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Display settings' }).evaluate((el) => el === document.activeElement), true);
  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radio', { name: 'High', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#desk-display-settings').count(), 0, 'Tab outside closes settings');
  console.log('Desktop display: all visible label clicks select and persist; Escape and Tab dismissal pass.');

  await page.evaluate(() => window.__desk.activate('corkboard'));
  await ready(page);
  const cardCount = await page.evaluate(() => window.__desk.scene().getObjectByName('corkboard:cards').count);
  for (let index = 0; index < cardCount; index++) {
    const point = await project(page, index);
    await page.mouse.move(point.x, point.y);
    await page.waitForFunction((index) => {
      const scene = window.__desk.scene();
      const outline = scene.getObjectByName('corkboard:card-hover');
      const cards = scene.getObjectByName('corkboard:cards');
      const expected = cards.matrix.clone();
      cards.getMatrixAt(index, expected);
      return outline.visible && Math.abs(outline.matrix.elements[12] - expected.elements[12]) < 1e-6 && Math.abs(outline.matrix.elements[13] - expected.elements[13]) < 1e-6;
    }, index);
    const rims = await page.evaluate(() => {
      let count = 0;
      window.__desk.scene().getObjectByName('hotspot:corkboard').traverse((o) => { if (o.userData.rim) count++; });
      return count;
    });
    assert.equal(rims, 0, `Card ${index} must not highlight the whole board`);
  }
  const blank = await page.evaluate(async (storeUrl) => {
    const { desk } = await import(storeUrl);
    const point = desk.camera.position.clone().set(0.88, 1.56, -0.44).project(desk.camera);
    return { x: (point.x + 1) * innerWidth / 2, y: (1 - point.y) * innerHeight / 2 };
  }, storeUrl);
  await page.mouse.move(blank.x, blank.y);
  await page.waitForFunction(() => !window.__desk.scene().getObjectByName('corkboard:card-hover').visible);
  assert.equal(await page.evaluate(() => window.__desk.state.hovered), null);
  const first = await project(page, 0);
  await page.mouse.click(first.x, first.y);
  await page.waitForFunction(() => !!window.__desk.state.card && window.__desk.state.panel?.kind === 'project');
  assert.equal(await page.evaluate(() => window.__desk.scene().getObjectByName('corkboard:card-hover').visible), false);
  console.log(`Corkboard: all ${cardCount} card centers select exactly one outline; zero parent rims; blank board clears hover; real card click opens project.`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-desk-overview]').click();
  await ready(page);
  await page.getByRole('button', { name: 'Display settings' }).click();
  for (const [label, mode] of [['Low', 'low'], ['Medium', 'mid'], ['High', 'high'], ['Auto', 'auto']]) await clickQuality(page, label, mode);
  console.log('Mobile viewport display: all four visible labels select correctly.');
  assert.deepEqual(errors, [], 'No browser errors');
  console.log('PASS: display and corkboard regressions; zero browser errors.');
} finally {
  await browser.close();
}
