/* Entry, shader preparation and visibility regressions against a local server:
   node scripts/desk-loading-regression.mjs [--url http://127.0.0.1:5199] */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const option = (name, fallback) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
const url = option('--url', 'http://127.0.0.1:5199');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const ready = (page) => page.waitForFunction(() => window.__desk?.idle(), null, { timeout: 90000 });
const parked = (page) => page.waitForFunction(() => window.__desk?.state.phase === 'parked', null, { timeout: 15000 });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${url}/?view=3d&quality=high`);
  await ready(page);
  await page.evaluate(() => {
    const context = document.querySelector('.desk-canvas canvas').getContext('webgl2');
    const getSyncParameter = context.getSyncParameter.bind(context);
    context.getSyncParameter = (sync, pname) => window.holdShaderFence && pname === context.SYNC_STATUS
      ? context.UNSIGNALED : getSyncParameter(sync, pname);
    window.setTestVisibility = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });

  // Leave while a quality change is still linking, then hide the tab. When
  // linking finishes in the background, returning must resume the exit.
  await page.evaluate(() => { window.holdShaderFence = true; window.__desk.run('quality low'); });
  await page.waitForFunction(() => window.__desk.holding);
  assert.equal(await page.evaluate(() => window.__desk.idle()), false, 'A held frame is not idle');
  await page.evaluate(() => window.__desk.exit());
  await page.waitForFunction(() => window.__desk.state.phase === 'exiting');
  await page.evaluate(() => { window.setTestVisibility(true); window.holdShaderFence = false; });
  await page.waitForFunction(() => !window.__desk.holding);
  await page.evaluate(() => window.setTestVisibility(false));
  await parked(page);
  assert.equal(await page.locator('#root').getAttribute('inert'), null);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('is-3d')), false);
  console.log('PASS exit resumes after a quality change finishes in a hidden tab');

  await page.locator('[data-view3d]:visible').first().click();
  await ready(page);
  // Newer selections supersede earlier preparation, and the final tier must
  // release its held frame before the desk reports itself idle.
  await page.evaluate(() => {
    window.__desk.run('quality high');
    window.__desk.run('quality mid');
    window.__desk.run('quality low');
  });
  await page.waitForFunction(() => !window.__desk.holding);
  await ready(page);
  assert.equal(await page.evaluate(() => window.__desk.state.quality), 'low');
  const before = await page.evaluate(() => window.__desk.stats().frame);
  await page.waitForTimeout(150);
  assert.ok(await page.evaluate(() => window.__desk.stats().frame) > before, 'Rendering resumes after the final quality selection');
  console.log('PASS rapid quality selections resume rendering at the final tier');

  await page.evaluate(() => window.__desk.exit());
  await parked(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('[data-view3d]:visible').first().click();
  await ready(page);
  assert.equal(await page.evaluate(() => window.__desk.state.entry), 'fade');
  await page.evaluate(() => window.__desk.exit());
  await parked(page);
  assert.equal(await page.locator('#root').getAttribute('inert'), null);
  console.log('PASS reduced-motion entry and exit');
  assert.deepEqual(errors, [], 'No browser errors or unhandled rejections');
} finally {
  await browser.close();
}
