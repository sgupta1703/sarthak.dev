/* Drags and throws the duck with the real mouse, tears paper, and runs a few
   easter eggs; screenshots each step. node scripts/physics-test.mjs --out <dir> */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots/physics';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const sleep = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: join(out, name) });

try {
  await page.goto('http://127.0.0.1:5199/?view=3d', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
  await sleep(2500);

  // Grab the duck, drag it across the desk, and fling it.
  const duck = await page.evaluate(() => window.__desk.toyScreen('duck'));
  await page.mouse.move(duck.x, duck.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(duck.x - i * 18, duck.y - i * 6); await sleep(30); }
  await sleep(600);
  await shot('1-duck-held.png');
  for (let i = 1; i <= 6; i++) { await page.mouse.move(duck.x - 216 - i * 40, duck.y - 72 + i * 10); await sleep(16); }
  await page.mouse.up();
  await sleep(1600);
  await shot('2-duck-thrown.png');

  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__desk.tear()); await sleep(450); }
  await sleep(1500);
  await shot('3-paper.png');

  await page.evaluate(() => window.__desk.run('ping subjugator'));
  await sleep(4200);
  await shot('4-ping.png');
  await page.evaluate(() => window.__desk.focus('monitor'));
  await sleep(1600);
  await page.evaluate(() => window.__desk.run('sudo rm -rf /'));
  await sleep(600);
  await shot('5-sudo-glitch.png');
  await sleep(1600);
  await page.evaluate(() => window.__desk.run('vim'));
  await sleep(500);
  await shot('6-vim.png');
  await page.focus('.desk-term-input');
  await page.keyboard.type(':q');
  await page.keyboard.press('Enter');
  await sleep(600);
  await page.evaluate(() => window.__desk.run('lights off'));
  await page.evaluate(() => window.__desk.set({ lamp: false }));
  await page.evaluate(() => window.__desk.focus('window'));
  await sleep(4500);
  await shot('7-lights-out-window.png');
  await page.evaluate(() => window.__desk.run('achievements'));
  await page.evaluate(() => window.__desk.focus('monitor'));
  await sleep(2000);
  await shot('8-achievements.png');
  console.log('state:', JSON.stringify(await page.evaluate(() => ({ physics: window.__desk.state.physics, achievements: window.__desk.state.achievements, lightsOut: window.__desk.state.lightsOut }))));
} catch (error) {
  console.log('FAILED:', error.message.split('\n')[0]);
  await shot('failed.png').catch(() => {});
}
console.log(`errors/warnings (${errors.length}):\n  ${errors.join('\n  ')}`);
await browser.close();
