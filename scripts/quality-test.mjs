/* Phase 8 checks against `npm run dev`: the detected tier and pixel ratio,
   pausing in a hidden tab, ?debug's panel, and a full dispose followed by a
   clean second visit. node scripts/quality-test.mjs [--out <dir>] */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots/quality';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const sleep = (ms) => page.waitForTimeout(ms);
const frame = () => page.evaluate(() => window.__desk.stats()?.frame || 0);

await page.goto('http://127.0.0.1:5199/', { waitUntil: 'networkidle' });
await sleep(800);
await page.click('[data-view3d]:visible');
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(2500);
const q = await page.evaluate(() => { window.__desk.run('quality'); return window.__desk.lines().at(-2); });
console.log('detected:', q);

// A hidden tab renders nothing.
const before = await frame();
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(600);
const a = await frame();
await sleep(600);
const b = await frame();
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(600);
const c = await frame();
console.log(`hidden tab: frames ${before} → ${a} → ${b} (paused: ${a === b}), visible again → ${c} (running: ${c > b})`);

// Pinning a tier from the terminal, and the low tier's look.
await page.evaluate(() => window.__desk.run('quality low'));
await sleep(1500);
await page.screenshot({ path: join(out, 'low-tier.png') });
console.log('low tier:', JSON.stringify(await page.evaluate(() => ({ quality: window.__desk.state.quality, mode: window.__desk.state.qualityMode, stats: window.__desk.stats() }))));
await page.evaluate(() => window.__desk.run('quality auto'));
await sleep(800);

// Leave, dispose, and come back.
await page.evaluate(() => window.__desk.exit());
await sleep(3500);
await page.evaluate(() => window.dispatchEvent(new Event('desk:dispose')));
await sleep(800);
console.log('after dispose, canvas present:', await page.evaluate(() => !!document.querySelector('.desk-canvas')));
await page.click('[data-view3d]:visible');
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(2500);
await page.screenshot({ path: join(out, 'second-visit.png') });
await page.evaluate(() => window.__desk.sound()); // the level meter starts on its first read
await sleep(300);
console.log('second visit:', JSON.stringify(await page.evaluate(() => ({ ready: window.__desk.ready, sound: window.__desk.sound(), stats: window.__desk.stats() }))));

// ?debug in dev: leva and r3f-perf.
await page.goto('http://127.0.0.1:5199/?view=3d&debug', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(3000);
await page.screenshot({ path: join(out, 'debug.png') });
console.log('debug panel:', await page.evaluate(() => ({ leva: !!document.querySelector('[class*="leva"]'), perf: [...document.querySelectorAll('body *')].some((d) => d.children.length === 0 && d.textContent.trim() === 'Triangles') })));

console.log(`console errors (${errors.length}):\n  ${errors.join('\n  ')}`);
await browser.close();
