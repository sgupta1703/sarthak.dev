/* Enters through the button (a real gesture), measures the output level of
   every effect and checks the on/off toggles. node scripts/sound-test.mjs */
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const sleep = (ms) => page.waitForTimeout(ms);
const level = async (label) => console.log(label, JSON.stringify(await page.evaluate(() => window.__desk.sound())));
await page.goto('http://127.0.0.1:5199/', { waitUntil: 'networkidle' });
await sleep(800);
await page.click('[data-view3d]:visible');
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(3000);
await level('after enter');
// Trigger in the page and watch the output for a second: loudest RMS window and sample peak, in dBFS.
const db = (v) => (20 * Math.log10(Math.max(v, 1e-6))).toFixed(1).padStart(6);
const peak = async (label, fn, arg) => {
  const r = await page.evaluate(async ([src, a]) => {
    new Function('a', src)(a);
    let rms = 0, pk = 0;
    for (let i = 0; i < 90; i++) { const l = window.__desk.sound(); rms = Math.max(rms, l.rms); pk = Math.max(pk, l.peak); await new Promise((r) => setTimeout(r, 12)); }
    return { rms, pk };
  }, [`(${fn})(a)`, arg]);
  console.log(label.padEnd(14), 'rms', db(r.rms), 'dB  peak', db(r.pk), 'dB');
};
await peak('ambient only', () => {});
for (const n of ['click', 'clink', 'squeak', 'crumple', 'blip', 'whoosh', 'notify', 'achievement', 'sonar', 'glitch', 'swish', 'paper']) { await peak(n, (x) => window.__desk.sfx(x), n); await sleep(400); }
await peak('key', () => window.__desk.sfx('key', 'KeyA'));
await peak('impact can', () => window.__desk.sfx('impact', 'can', 3));
await peak('impact pen', () => window.__desk.sfx('impact', 'pen', 3));
await peak('lamp', () => window.__desk.sfx('lamp', true));
await page.evaluate(() => window.__desk.run('sound off'));
await sleep(1500);
await level('after sound off');
await page.evaluate(() => window.__desk.run('sound on'));
await sleep(1500);
await level('after sound on');
await page.click('.desk-sound');
await sleep(1500);
await level('after hud toggle');
console.log('stored:', await page.evaluate(() => localStorage.getItem('desk3d')));
await page.click('.desk-sound');
await page.evaluate(() => window.__desk.exit());
await sleep(3500);
await level('after exit');
console.log(`errors/warnings (${errors.length}):\n  ${errors.join('\n  ')}`);
await browser.close();
