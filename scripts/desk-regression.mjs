/* Browser regressions for desk navigation, panels, quality, and lifecycle.
   Run against npm run dev, or pass --url http://127.0.0.1:4173 for a build. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const option = (name, fallback) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
const url = option('--url', 'http://127.0.0.1:5199');
const out = option('--out', join(tmpdir(), 'desk-regression'));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const observe = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
};
const ready = (page) => page.waitForFunction(() => window.__desk?.idle(), null, { timeout: 60000 });
const parked = (page) => page.waitForFunction(() => window.__desk?.state.phase === 'parked' && !document.documentElement.classList.contains('is-3d'), null, { timeout: 20000 });
const overview = async (page) => {
  await page.locator('[data-desk-overview]').click();
  await ready(page);
  assert.equal(await page.evaluate(() => window.__desk.state.focus), 'overview');
  assert.equal(await page.evaluate(() => window.__desk.state.panel), null);
};
const contained = async (page, selector) => {
  const box = await page.locator(selector).boundingBox();
  const size = page.viewportSize();
  assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width + 1 && box.y + box.height <= size.height + 1, `${selector} must fit the viewport: ${JSON.stringify(box)}`);
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  observe(page);
  await page.goto(`${url}/?view=3d&quality=high`);
  await ready(page);
  await contained(page, '[data-desk-overview]');
  await page.waitForTimeout(800);
  console.log('High overview render totals:', await page.evaluate(() => window.__desk.stats()));
  await page.screenshot({ path: join(out, 'desktop-overview.png') });

  await page.evaluate(() => window.__desk.activate('keyboard'));
  await page.waitForSelector('.desk-panel');
  await ready(page);
  await page.waitForTimeout(500);
  await contained(page, '.desk-panel');
  await page.screenshot({ path: join(out, 'desktop-panel.png') });
  await overview(page);
  await page.evaluate(() => window.__desk.activate('monitor'));
  await ready(page);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-desk-overview')), true, 'Shift+Tab must leave the terminal');
  await page.screenshot({ path: join(out, 'desktop-monitor.png') });
  await overview(page);

  // A visible quality setting must override the initial URL preference.
  await page.getByRole('button', { name: 'Display settings' }).click();
  const clickQuality = async (label) => {
    const box = await page.locator('.desk-quality-options span').filter({ hasText: new RegExp(`^${label}$`) }).boundingBox();
    assert.ok(box, `Quality option ${label} should be visible`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await clickQuality('Low');
  await page.waitForFunction(() => window.__desk.state.quality === 'low');
  await clickQuality('Auto');
  await page.waitForFunction(() => window.__desk.state.qualityMode === 'auto');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__desk.run('quality high'));

  // Going home during a flight must cancel the pending detail action.
  await page.evaluate(() => window.__desk.activate('phone'));
  await overview(page);
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => window.__desk.state.panel), null);

  // Snapshot ownership: replacement and final unmount each dispose the texture.
  await page.locator('.desk-exit').click();
  await parked(page);
  for (let i = 0; i < 2; i++) {
    await page.locator('[data-view3d]:visible').first().click();
    await ready(page);
    await page.waitForTimeout(400);
    if (i) assert.ok(await page.evaluate(() => window.snapshotDisposals > 0), 'Replacing the snapshot must dispose its old texture');
    await page.evaluate(() => {
      const texture = window.__desk.scene().getObjectByName('screen').material.uniforms.uSnapshot.value;
      if (!texture) throw new Error('Expected an entry snapshot');
      window.snapshotDisposals = 0;
      texture.addEventListener('dispose', () => { window.snapshotDisposals++; });
    });
    await page.locator('.desk-exit').click();
    await parked(page);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('desk:dispose')));
  await page.waitForFunction(() => !document.querySelector('.desk-canvas'));
  assert.ok(await page.evaluate(() => window.snapshotDisposals > 0), 'Unmount must dispose the retained snapshot');
  await page.close();
  console.log('PASS desktop panels, Overview, keyboard, quality, snapshot disposal');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  observe(mobile);
  await mobile.goto(`${url}/?view=3d&quality=mid`);
  await ready(mobile);
  await contained(mobile, '[data-desk-overview]');
  const points = await mobile.evaluate(() => ['monitor', 'phone', 'keyboard', 'corkboard', 'shelf', 'devboard'].map(id => ({ id, ...window.__desk.screenOf(id) })));
  for (const p of points) assert.ok(p.x >= 8 && p.x <= 382 && p.y > 70 && p.y < 760, `Mobile overview should show ${p.id}: ${JSON.stringify(p)}`);
  await mobile.screenshot({ path: join(out, 'mobile-overview.png') });
  await mobile.evaluate(() => window.__desk.activate('keyboard'));
  await mobile.waitForSelector('.desk-panel');
  await ready(mobile);
  await mobile.waitForTimeout(500);
  await contained(mobile, '.desk-panel');
  await mobile.screenshot({ path: join(out, 'mobile-panel.png') });
  await overview(mobile);
  await mobile.close();
  console.log('PASS mobile framing, panels, and Overview');

  // Cancel a cold deep link while its models are still on the network.
  const slow = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  observe(slow);
  const held = [];
  await slow.route('**/3d/models/*.glb', route => new Promise(resolve => held.push(async () => { await route.continue().catch(() => {}); resolve(); })));
  await slow.goto(`${url}/?view=3d`);
  await slow.waitForFunction(() => window.__desk?.state.phase === 'boot', null, { timeout: 20000 });
  await slow.locator('.desk-exit').click();
  await parked(slow);
  assert.equal(await slow.locator('#root').getAttribute('inert'), null);
  await Promise.all(held.map(release => release()));
  await slow.waitForTimeout(800);
  assert.equal(await slow.evaluate(() => window.__desk.state.phase), 'parked');
  await slow.close();
  console.log('PASS cancellation during asset loading');
  assert.deepEqual(errors, [], 'Browser console must be free of errors');
  console.log(`PASS all desk regressions. Screenshots: ${out}`);
} finally {
  await browser.close();
}
