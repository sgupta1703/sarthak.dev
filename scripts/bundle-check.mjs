/* Proves the 2D page doesn't download the desk until someone shows intent.
   Run against a production build: npm run build && npx vite preview --port 4173
   node scripts/bundle-check.mjs [--url http://127.0.0.1:4173] */
import { chromium } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';

const url = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:4173';
const DESK = /\/assets\/(Experience|snapshot|PhysicsWorld|guide|rapier|web-llm)[^/]*\.js$/;

// Static: the entry chunk must not contain three.js.
const assets = readdirSync('dist/assets');
const entry = assets.find((f) => /^index-.*\.js$/.test(f));
const entrySource = readFileSync(`dist/assets/${entry}`, 'utf8');
console.log(`entry ${entry}: ${(entrySource.length / 1024).toFixed(1)} kB, contains three.js: ${/WebGLRenderer|WebGLRenderTarget/.test(entrySource)}`);

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const fetched = [];
page.on('request', (r) => { if (r.resourceType() === 'script') fetched.push(new URL(r.url()).pathname); });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(4000);
await page.mouse.wheel(0, 2400);
await page.waitForTimeout(2500);
const before = fetched.filter((f) => DESK.test(f));
console.log('scripts after load + scroll:', fetched.join(' '));
console.log('desk chunks before intent:', before.length ? before.join(' ') : 'none ✓');
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(800);
await page.hover('[data-view3d]:visible');
await page.waitForTimeout(2500);
console.log('desk chunks after hover:', fetched.filter((f) => DESK.test(f)).join(' ') || 'none');
await browser.close();
process.exit(before.length ? 1 : 0);
