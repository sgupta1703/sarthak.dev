/* Screenshot harness for the 2D site and the 3D mode.

   node scripts/shoot.mjs --out <dir> [--url http://127.0.0.1:5199] [--mode 2d|3d|gl]
                          [--poses overview,monitor,...] [--sizes 1440x900,390x844]

   Prints console errors and every script the page requested, so the run
   doubles as a check that the 2D page never fetches the 3D chunks. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1]?.startsWith('--') ? 'true' : all[i + 1] ?? 'true']);
  return pairs;
}, []));
const url = args.url || 'http://127.0.0.1:5199';
const out = args.out || 'shots';
const mode = args.mode || '2d';
const sizes = (args.sizes || '1440x900,390x844').split(',').map((s) => s.split('x').map(Number));
const poses = (args.poses || 'overview').split(',');
const query = args.query || '';
mkdirSync(out, { recursive: true });

// Use the real GPU when there is one; headless Chromium otherwise falls back to SwiftShader.
const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [width, height] of sizes) {
  const mobile = width < 700;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: args.scheme || 'dark',
    reducedMotion: args.reduced ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  const scripts = new Set();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
    else if (args.verbose && ['warning', 'log'].includes(msg.type())) console.log(`  [${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('request', (req) => {
    if (req.resourceType() === 'script') scripts.add(new URL(req.url()).pathname);
  });
  const tag = `${width}x${height}`;

  if (mode === 'gl') {
    await page.goto('about:blank');
    console.log(tag, await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'no webgl2';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    }));
    await context.close();
    continue;
  }

  await page.goto(url + query, { waitUntil: 'networkidle' });
  await sleep(2500);

  if (mode === 'morph') {
    if (args.at) {
      await page.evaluate((target) => {
        const y = document.getElementById(target).getBoundingClientRect().top + window.scrollY;
        window.__lenis.scrollTo(y, { immediate: true, force: true });
      }, args.at);
      await sleep(1800);
    }
    await page.hover('[data-view3d]:visible');
    await sleep(1500);
    await page.mouse.move(width / 2, height / 2);
    await sleep(600);
    const before = await page.screenshot({ path: join(out, `morph-${tag}-0-before.png`) });
    await page.click('[data-view3d]:visible');
    await page.waitForFunction(() => document.documentElement.classList.contains('is-3d'), null, { timeout: 30000 });
    const covered = await page.screenshot({ path: join(out, `morph-${tag}-1-covered.png`) });
    for (let i = 0; i < 6; i++) {
      await sleep(300);
      await page.screenshot({ path: join(out, `morph-${tag}-2-dolly-${i}.png`) });
    }
    await page.waitForFunction(() => window.__desk?.ready, null, { timeout: 30000 });
    await sleep(1500);
    await page.evaluate(() => window.__desk.exit());
    for (let i = 0; i < 4; i++) {
      await sleep(320);
      await page.screenshot({ path: join(out, `morph-${tag}-3-exit-${i}.png`) });
    }
    await page.waitForFunction(() => !document.documentElement.classList.contains('is-3d') && window.__desk?.state.phase === 'parked', null, { timeout: 30000 });
    await sleep(800);
    const after = await page.screenshot({ path: join(out, `morph-${tag}-4-after.png`) });
    const diff = async (a, b) => {
      const probe = await context.newPage();
      const result = await probe.evaluate(async ([x, y]) => {
        const load = (src) => new Promise((r) => { const img = new Image(); img.onload = () => r(img); img.src = src; });
        const [ia, ib] = await Promise.all([load(x), load(y)]);
        const c = document.createElement('canvas');
        c.width = ia.width; c.height = ia.height;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(ia, 0, 0);
        const da = ctx.getImageData(0, 0, c.width, c.height).data;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(ib, 0, 0);
        const db = ctx.getImageData(0, 0, c.width, c.height).data;
        let sum = 0; let big = 0;
        for (let i = 0; i < da.length; i += 4) {
          const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
          sum += d;
          if (d > 24) big++;
        }
        const n = da.length / 4;
        return { meanDiff: +(sum / n).toFixed(2), pctPixelsOff: +((big / n) * 100).toFixed(2) };
      }, [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`]);
      await probe.close();
      return result;
    };
    console.log(`[${tag}] before vs covered`, JSON.stringify(await diff(before, covered)));
    console.log(`[${tag}] before vs after-exit`, JSON.stringify(await diff(before, after)));
  } else if (mode === '2d') {
    const stops = (args.stops || 'top,about,qualcomm,projects,contact').split(',');
    for (const id of stops) {
      await page.evaluate((target) => {
        const el = target === 'top' ? document.body : document.getElementById(target);
        const y = target === 'top' ? 0 : el.getBoundingClientRect().top + window.scrollY;
        window.__lenis ? window.__lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y);
      }, id);
      await sleep(1600);
      await page.screenshot({ path: join(out, `2d-${tag}-${id}.png`) });
    }
  } else {
    if (!query.includes('view=3d')) {
      await page.hover('[data-view3d]:visible').catch(() => {});
      await sleep(300);
      await page.click('[data-view3d]:visible');
    }
    try {
      await page.waitForFunction(() => window.__desk?.ready, null, { timeout: Number(args.timeout || 60000) });
    } catch (error) {
      await page.screenshot({ path: join(out, `3d-${tag}-timeout.png`) });
      console.log(`[${tag}] never became ready. errors:`, errors.join('\n  '));
      console.log(`[${tag}] state:`, await page.evaluate(() => JSON.stringify(window.__desk?.state ?? null, (k, v) => (typeof v === 'function' ? undefined : v))));
      throw error;
    }
    if (args.set) await page.evaluate((patch) => window.__desk.set(JSON.parse(patch)), args.set);
    if (args.commands) {
      await sleep(2500);
      for (const cmd of args.commands.split(';')) {
        await page.evaluate((c) => window.__desk.run(c), cmd.trim());
        await page.waitForFunction(() => !window.__desk.state.transit && !window.__desk.busy?.(), null, { timeout: 15000 }).catch(() => {});
        await sleep(Number(args.commandGap || 900));
      }
    }
    if (args.type) {
      await sleep(2500);
      // "\n" in the argument means Enter.
      await page.keyboard.type(args.type.replaceAll('\\n', '\n'), { delay: 45 });
      await sleep(1500);
    }
    if (args.press) {
      for (const key of args.press.split(',')) { await page.keyboard.press(key); await sleep(400); }
    }
    await sleep(Number(args.settle || 4000));
    for (const pose of poses) {
      if (pose.startsWith('@')) {
        // @id or @id:{json opts} activates the object (behaviour + panel), not just the camera.
        const [id, opts] = pose.slice(1).split(/:(.+)/);
        await page.evaluate(([i, o]) => window.__desk.activate(i, o ? JSON.parse(o) : {}), [id, opts]);
        await page.waitForFunction(() => window.__desk.idle(), null, { timeout: 20000 }).catch(() => {});
        await sleep(Number(args.poseSettle || 1200));
      } else if (pose.startsWith('~')) {
        await page.evaluate((id) => window.__desk.hover(id), pose.slice(1));
        await sleep(600);
      } else if (pose !== 'current') {
        await page.evaluate((id) => window.__desk.focus(id, { instant: false }), pose);
        await page.waitForFunction(() => window.__desk.idle(), null, { timeout: 20000 }).catch(() => {});
        await sleep(Number(args.poseSettle || 1200));
      }
      await page.screenshot({ path: join(out, `3d-${tag}-${pose.replace(/[^\w-]/g, '_').slice(0, 40)}.png`) });
    }
    if (args.stats) console.log(tag, 'stats', JSON.stringify(await page.evaluate(() => window.__desk.stats())));
    if (args.exit) {
      await page.evaluate(() => window.__desk.exit());
      await page.waitForFunction(() => !document.documentElement.classList.contains('is-3d'), null, { timeout: 20000 }).catch(() => {});
      await sleep(1500);
      await page.screenshot({ path: join(out, `3d-${tag}-after-exit.png`) });
    }
  }

  console.log(`[${tag}] scripts:`, [...scripts].filter((s) => !s.includes('node_modules/.vite')).join(' '));
  console.log(`[${tag}] errors (${errors.length}):`, errors.join('\n  '));
  await context.close();
}

await browser.close();
