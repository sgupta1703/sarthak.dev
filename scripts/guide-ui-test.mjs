/* Asks JARVIS through the desk's terminal: against mocked /api/guide
   streams (an answer with a camera move, a rate-limit notice), then against
   the real dev middleware (offline without a key).
   node scripts/guide-ui-test.mjs [--out <dir>] */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots/guide';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const sleep = (ms) => page.waitForTimeout(ms);
const answer = () => page.evaluate(() => {
  const lines = window.__desk.lines();
  const i = lines.map((l) => l.startsWith('jarvis')).lastIndexOf(true);
  return lines.slice(i).join('\n');
});
const waitIdle = () => page.waitForFunction(() => !window.__desk.busy(), null, { timeout: 20000 });

await page.goto('http://127.0.0.1:5199/?view=3d&focus=monitor', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 60000 });
await sleep(2500);

// 1. A live answer, streamed, with a camera move after the text.
await page.route('**/api/guide', (route) => route.fulfill({
  status: 200,
  headers: { 'content-type': 'application/x-ndjson' },
  body: [
    { type: 'text', text: 'At Qualcomm, Sarthak built an on-device pipeline for voice and images ' },
    { type: 'text', text: 'that runs entirely on Snapdragon. Pointing you at the phone.' },
    { type: 'tool', name: 'focus_object', id: 'phone' },
    { type: 'done' },
  ].map((e) => JSON.stringify(e)).join('\n') + '\n',
}));
await page.evaluate(() => window.__desk.run('tell me about qualcomm'));
await waitIdle();
console.log('live:', JSON.stringify(await answer()));
await sleep(2200);
console.log('focus after tool:', await page.evaluate(() => window.__desk.state.focus));
await page.screenshot({ path: join(out, '1-live-tool.png') });

// 2. Rate limited: a notice, then the offline answer.
await page.unroute('**/api/guide');
await page.route('**/api/guide', (route) => route.fulfill({
  status: 200,
  headers: { 'content-type': 'application/x-ndjson' },
  body: `${JSON.stringify({ type: 'unavailable', code: 'limited', message: 'JARVIS needs a breather. Give it a minute.' })}\n`,
}));
await page.evaluate(() => window.__desk.focus('monitor'));
await sleep(1800);
await page.evaluate(() => window.__desk.run('what awards has he won?'));
await waitIdle();
console.log('limited:', JSON.stringify(await answer()));
await page.screenshot({ path: join(out, '2-limited.png') });

// 3. The real dev middleware without a key: offline from then on. Runs last,
//    since the page stops calling a guide that has no key.
await page.unroute('**/api/guide');
await page.evaluate(() => window.__desk.run('what did you build at qualcomm?'));
await waitIdle();
console.log('offline:', JSON.stringify(await answer()));

// 4. Voice: JARVIS reads answers aloud when asked to.
await page.evaluate(() => window.__desk.run('voice on'));
await sleep(300);
console.log('voice:', await page.evaluate(() => [window.__desk.lines().at(-1), localStorage.getItem('desk3d-voice')].join(' | ')));
await page.evaluate(() => window.__desk.run('voice off'));

console.log(`console errors (${errors.length}):\n  ${errors.join('\n  ')}`);
await browser.close();
