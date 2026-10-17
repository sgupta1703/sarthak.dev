/* A phone in portrait against `npm run dev`: enter from the hero button, tap a
   hotspot, step back with the HUD, tap the monitor to type, and drag the
   duck with a finger. node scripts/mobile-test.mjs [--out <dir>] */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots/mobile';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const sleep = (ms) => page.waitForTimeout(ms);
const state = (k) => page.evaluate((key) => window.__desk.state[key], k);
const tapAt = async (p) => page.touchscreen.tap(Math.round(p.x), Math.round(p.y));

await page.goto('http://127.0.0.1:5199/', { waitUntil: 'networkidle' });
await sleep(1200);
await page.tap('[data-view3d]:visible');
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(2500);
console.log('portrait:', await state('portrait'), '| quality:', await state('quality'));
await page.screenshot({ path: join(out, '1-overview.png') });

// Tap the phone on the desk.
await tapAt(await page.evaluate(() => window.__desk.screenOf('phone')));
await sleep(2200);
console.log('after tapping the phone, focus =', await state('focus'), '| panel =', JSON.stringify(await state('panel')));
await page.screenshot({ path: join(out, '2-phone.png') });

// Close the panel, then step back with the HUD's thumb button.
await page.evaluate(() => window.__desk.state.panel && document.querySelector('.desk-panel-close')?.click());
await sleep(400);
const back = await page.$('.desk-back');
const box = await back.boundingBox();
console.log('back button:', `${Math.round(box.width)}x${Math.round(box.height)} at y=${Math.round(box.y)}`);
await page.tap('.desk-back');
await sleep(2000);
console.log('after back, focus =', await state('focus'));

// Tap the monitor's screen: the terminal's input takes focus (opens the keyboard).
await tapAt(await page.evaluate(() => window.__desk.screenOf('monitor')));
await sleep(2200);
await tapAt(await page.evaluate(() => window.__desk.screenOf('monitor')));
await sleep(300);
console.log('monitor tap: focus =', await state('focus'), '| input focused =', await page.evaluate(() => document.activeElement?.classList.contains('desk-term-input')));
await page.screenshot({ path: join(out, '3-monitor.png') });

// Drag the duck with a finger.
await page.tap('.desk-back');
await sleep(2000);
const duck = await page.evaluate(() => window.__desk.toyScreen('duck'));
const cdp = await context.newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y) }] });
await touch('touchStart', duck.x, duck.y);
for (let i = 1; i <= 14; i++) { await touch('touchMove', duck.x - i * 6, duck.y - i * 4); await sleep(30); }
await sleep(500);
for (let i = 1; i <= 5; i++) { await touch('touchMove', duck.x - 84 - i * 18, duck.y - 56 + i * 4); await sleep(16); }
await touch('touchEnd');
await sleep(1500);
const moved = await page.evaluate(() => window.__desk.toyScreen('duck'));
console.log(`duck: (${Math.round(duck.x)},${Math.round(duck.y)}) → (${Math.round(moved.x)},${Math.round(moved.y)}) | physics: ${await state('physics')}`);
await page.screenshot({ path: join(out, '4-duck.png') });

console.log(`console errors (${errors.length}):\n  ${errors.join('\n  ')}`);
await browser.close();
