/* Renders public/og-image.png, the picture shown when someone shares a link to
   the site: the film's opening, with the home page's first lines beside it. Run
   it after changing those lines in src/content/portfolio.js or rendering the
   opening again: node scripts/og-image.mjs */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { HOME } from '../src/content/portfolio.js';

const escape = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const lines = HOME.lines.slice(0, HOME.lines.indexOf(null)).map((line) => `<p>${line.map((s) => escape(s.t)).join('')}</p>`).join('');
const picture = readFileSync('public/film/wide-opening.webp').toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<!doctype html><meta charset="utf-8">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500&display=block">
  <style>
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; background: #6aaeea url(data:image/webp;base64,${picture}) 0 50% / cover; color: #0d2040; font: 500 21px/1.6 Geist; }
    div { position: absolute; right: 36px; bottom: 60px; width: 340px; }
    .site { margin-top: 16px; font-weight: 600; }
  </style>
  <div>${lines}<p class="site">sarthakg.dev</p></div>`, { waitUntil: 'networkidle' });
const loaded = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => f.status === 'loaded'); });
if (!loaded) throw new Error('Geist did not load, so the image was not written.');
await page.screenshot({ path: 'public/og-image.png' });
console.log('public/og-image.png');
await Promise.race([browser.close(), new Promise((r) => { setTimeout(r, 3000); })]);
process.exit(0);
