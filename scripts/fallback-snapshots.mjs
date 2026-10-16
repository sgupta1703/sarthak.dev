/* Renders public/3d/site-snapshot(.webp|-light.webp): the hero as the monitor
   shows it when a live capture of the page fails. Run with the dev server up:
   node scripts/fallback-snapshots.mjs [--url http://127.0.0.1:5199] */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const url = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:5199';
mkdirSync('public/3d', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

for (const [scheme, file] of [['dark', 'site-snapshot.webp'], ['light', 'site-snapshot-light.webp']]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  const png = await page.screenshot();
  const webp = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.86));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    return btoa(s);
  }, png.toString('base64'));
  writeFileSync(`public/3d/${file}`, Buffer.from(webp, 'base64'));
  console.log(file, Buffer.from(webp, 'base64').length, 'bytes');
  await page.close();
}
await browser.close();
