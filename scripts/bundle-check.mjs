/* Proves the 2D page doesn't download the desk until someone shows intent.
   Run against a production build: npm run build && npx vite preview --port 4173
   node scripts/bundle-check.mjs [--url http://127.0.0.1:4173] */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';

const url = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:4173';
const DESK = /\/assets\/(Experience|snapshot|PhysicsWorld|detect-gpu|guide|rapier|web-llm)[^/]*\.js$/;

// Static: the entry chunk must not contain three.js.
const assets = readdirSync('dist/assets');
const entry = assets.find((f) => /^index-.*\.js$/.test(f));
const entrySource = readFileSync(`dist/assets/${entry}`, 'utf8');
console.log(`entry ${entry}: ${(entrySource.length / 1024).toFixed(1)} kB, contains three.js: ${/WebGLRenderer|WebGLRenderTarget/.test(entrySource)}`);
assert.doesNotMatch(entrySource, /WebGLRenderer|WebGLRenderTarget/, 'Keep the renderer out of the main entry chunk');

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const fetched = [];
const deskAssets = [];
page.on('request', (r) => {
  const path = new URL(r.url()).pathname;
  if (r.resourceType() === 'script') fetched.push(path);
  if (/^\/3d\/(models|benchmarks)\//.test(path)) deskAssets.push(path);
});
try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);
  await page.mouse.wheel(0, 2400);
  await page.waitForTimeout(2500);
  const before = fetched.filter((f) => DESK.test(f));
  console.log('scripts after load + scroll:', fetched.join(' '));
  console.log('desk chunks before intent:', before.length ? before.join(' ') : 'none ✓');
  assert.deepEqual(before, [], 'The desk code must wait for intent');
  assert.deepEqual(deskAssets, [], 'The desk models and GPU benchmarks must wait for intent');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  await page.hover('[data-view3d]:visible');
  await page.waitForTimeout(2500);
  const after = fetched.filter((f) => DESK.test(f));
  console.log('desk chunks after hover:', after.join(' ') || 'none');
  assert.ok(after.some((f) => /\/Experience[^/]*\.js$/.test(f)), 'Hover must prefetch the desk');
  assert.ok(!after.some((f) => /detect-gpu/.test(f)), 'The GPU check waits for the click');
  console.log('PASS desk code and assets load only after intent');
} finally {
  await browser.close();
}
