/* Renders public/og-image.png, the picture shown when someone shares a link to
   the site: the name and the home page's first lines. Run it after changing
   those lines in src/content/portfolio.js: node scripts/og-image.mjs */
import { chromium } from 'playwright';
import { HOME, PROFILE } from '../src/content/portfolio.js';

const escape = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const lines = HOME.lines.slice(0, HOME.lines.indexOf(null))
  .map((line) => `<p>${line.map((s) => (s.href ? `<u>${escape(s.t)}</u>` : escape(s.t))).join('')}</p>`).join('');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<!doctype html><meta charset="utf-8">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Text&display=block">
  <style>
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; padding: 0 120px; display: flex; flex-direction: column; justify-content: center;
      background: #fcfaf6; color: #000; font: 32px/1.6 "Libre Caslon Text"; -webkit-font-smoothing: antialiased; }
    h1 { font-size: 72px; font-weight: 400; line-height: 1.15; letter-spacing: -0.02em; }
    .place { font-size: 26px; letter-spacing: 0.025em; margin-bottom: 52px; }
    u { text-decoration-thickness: 1px; text-underline-offset: 0.16em; text-decoration-color: rgb(0 0 0 / 55%); }
    .site { font-size: 26px; text-align: right; margin-top: 24px; }
  </style>
  <h1>${escape(PROFILE.name)}</h1><p class="place">${escape(PROFILE.location)}</p>${lines}<p class="site">sarthakg.dev</p>`, { waitUntil: 'networkidle' });
const loaded = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('32px "Libre Caslon Text"') && [...document.fonts].some((f) => f.status === 'loaded'); });
if (!loaded) throw new Error('Libre Caslon Text did not load, so the image was not written.');
await page.screenshot({ path: 'public/og-image.png' });
await browser.close();
console.log('public/og-image.png');
