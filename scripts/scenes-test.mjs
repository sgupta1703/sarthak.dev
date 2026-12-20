/* The home page's scenes (src/site/scenes), against `npm run dev` or a build:
   node scripts/scenes-test.mjs [--url http://127.0.0.1:5199] [--perf] [--part scenes|rest]
   The two parts can run at the same time, in two processes, to finish sooner. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:5199';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.thread-canvas', { state: 'attached' });
  await page.waitForTimeout(900);
  return { page, close: async () => { assert.deepEqual(errors, [], 'no browser errors'); await context.close(); } };
}
/* Scroll to where a scene's t is `at`, and let it settle. */
const play = async (page, name, at, wait = 500) => {
  await page.evaluate(([name, at]) => {
    const el = document.querySelector(`[data-scene="${name}"]`);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight * 0.85) * at, behavior: 'instant' });
  }, [name, at]);
  await page.waitForTimeout(wait);
};
/* A coarse picture of the canvas, to tell two moments apart. */
const look = (page) => page.evaluate(() => {
  const small = document.createElement('canvas');
  small.width = 160; small.height = 100;
  const ctx = small.getContext('2d');
  ctx.drawImage(document.querySelector('.thread-canvas'), 0, 0, 160, 100);
  return [...ctx.getImageData(0, 0, 160, 100).data];
});
/* Where, in the stretch between one scene and the next, to stop. Empty names are the top and the end of the page. */
const between = async (page, from, to, at) => {
  await page.evaluate(([from, to, at]) => {
    const top = (name) => document.querySelector(`[data-scene="${name}"]`).getBoundingClientRect().top + scrollY;
    const a = from ? top(from) + document.querySelector(`[data-scene="${from}"]`).offsetHeight - innerHeight * 0.85 : 0;
    const b = to ? top(to) : document.documentElement.scrollHeight - innerHeight;
    window.scrollTo({ top: a + (b - a) * at, behavior: 'instant' });
  }, [from, to, at]);
  await page.waitForTimeout(450);
};
/* How much of the canvas behind some text isn't the plain ground. */
const behind = (page, selector) => page.evaluate((selector) => {
  const canvas = document.querySelector('.thread-canvas');
  const k = canvas.width / canvas.clientWidth;
  return [...document.querySelectorAll(selector)].reduce((sum, el) => {
    const r = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const { width } = range.getBoundingClientRect();
    const { data } = canvas.getContext('2d').getImageData(r.left * k, r.top * k, width * k, r.height * k);
    let n = 0;
    for (let i = 4; i < data.length; i += 4) if (Math.abs(data[i] - data[0]) > 20) n += 1;
    return sum + n;
  }, 0);
}, selector);
const differ = (a, b) => a.filter((v, i) => Math.abs(v - b[i]) > 12).length / a.length; // share that changed

async function scenes(options, label) {
  const { page, close } = await open(options);
  const names = await page.evaluate(() => [...document.querySelectorAll('.scene')].map((el) => el.dataset.scene));
  assert.equal(names.length, 6);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing sticks out sideways');
  await page.waitForTimeout(2800);
  assert.equal(await behind(page, '.home p, .home-links a, .nav a, .loc'), 0, 'at the top the line clears the words');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.home-links a, .home-links button')].every((el) => el.getBoundingClientRect().bottom < innerHeight)), 'the links are on the first screen');
  const first = await look(page);
  assert.ok(first.filter((v, n) => n % 4 === 0 && v < 235).length > 60, 'and it has drawn itself');
  for (const name of names) {
    const looks = [];
    for (const at of [0, 0.5, 1]) { await play(page, name, at); looks.push(await look(page)); }
    assert.ok(differ(looks[0], looks[1]) > 0.004 && differ(looks[1], looks[2]) > 0.004, `${name} changes as it plays (${differ(looks[0], looks[1])}, ${differ(looks[1], looks[2])})`);
    const box = await page.evaluate((name) => {
      const r = document.querySelector(`[data-caption="${name}"]`).getBoundingClientRect();
      return r.top > innerHeight * 0.5 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    }, name);
    assert.ok(box, `${name}: its caption fits`);
    // Wherever you stop in a scene, a little more scrolling should do something.
    let last = null;
    for (let at = 0.04; at < 0.9; at += 0.085) {
      await play(page, name, at, 130);
      const now = await look(page);
      if (last) assert.ok(differ(last, now) > 0.0004, `${name} stands still around ${at.toFixed(2)}`);
      last = now;
    }
  }
  for (const [i, name] of ['', ...names].entries()) {
    const to = names[i] ?? '';
    const looks = [];
    for (const at of [0.2, 0.5, 0.8]) { await between(page, name, to, at); looks.push(await look(page)); }
    assert.ok(looks.every((l) => new Set(l.filter((_, n) => n % 4 === 0)).size > 3), `${name || 'top'} to ${to || 'end'}: there is always something drawn`);
    assert.ok(differ(looks[0], looks[1]) > 0.004 && differ(looks[1], looks[2]) > 0.004, `${name || 'top'} to ${to || 'end'} keeps moving`);
  }
  console.log(`PASS every hand-off (${label})`);
  await between(page, names.at(-1), '', 1);
  await page.waitForTimeout(400);
  assert.equal(await behind(page, '.scenes-end p, .foot a'), 0, 'at the end the line clears the words');
  const figures = await page.evaluate(() => [...document.querySelectorAll('.scene-number')].map((el) => el.textContent));
  assert.deepEqual(figures, ['400+', '5,000+', '10 Hz', '200'], 'figures finish on their real values');
  console.log(`PASS every scene plays (${label})`);
  await close();
}

async function around() {
  const { page, close } = await open();
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 600);
  const path = await page.evaluate(() => new Promise((resolve) => {
    const ys = []; const t0 = performance.now();
    const step = () => { ys.push(scrollY); if (performance.now() - t0 < 1400) requestAnimationFrame(step); else resolve(ys); };
    step();
  }));
  assert.ok(Math.abs(path.at(-1) - 600) < 3 && new Set(path.map(Math.round)).size > 12, 'the wheel glides 600px');
  console.log('PASS the wheel glides');

  await page.evaluate(() => window.scrollTo({ top: 1e7, behavior: 'instant' }));
  await page.waitForTimeout(500);
  await page.click('.scenes-end a[href="#work"]');
  await page.waitForFunction(() => !document.querySelector('.scene') && scrollY === 0);
  await page.goBack();
  await page.waitForSelector('.thread-canvas', { state: 'attached' });
  console.log('PASS leaving for work and coming back');
  await close();

  const still = await open({ reducedMotion: 'reduce' });
  await play(still.page, 'frames', 0);
  const before = await look(still.page);
  await play(still.page, 'frames', 1);
  assert.equal(differ(before, await look(still.page)), 0, 'a scene is one still picture');
  assert.equal(await still.page.textContent('[data-caption="frames"] .scene-number'), '200', 'shown finished');
  await still.close();
  console.log('PASS reduced motion');
}

/* A phone on its side has barely any height to fit things in. */
async function sideways() {
  const { page, close } = await open({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  await page.waitForTimeout(2800);
  assert.equal(await behind(page, '.nav a, .loc'), 0, 'at the top the line clears the words');
  await between(page, 'frames', '', 1);
  await page.waitForTimeout(400);
  assert.equal(await behind(page, '.foot a'), 0, 'at the end it clears the footer');
  console.log('PASS a phone on its side');
  await close();
}

async function desk() {
  const { page, close } = await open();
  await page.evaluate(() => window.scrollTo({ top: 1e7, behavior: 'instant' }));
  await page.waitForTimeout(700);
  const y = await page.evaluate(() => scrollY);
  await page.hover('.foot [data-view3d]');
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 500);
  await page.waitForTimeout(500);
  const before = await page.screenshot();
  await page.click('.foot [data-view3d]');
  await page.waitForFunction(() => document.documentElement.classList.contains('is-3d'), null, { timeout: 45000 });
  const covered = await page.screenshot();
  const probe = await page.context().newPage();
  const off = await probe.evaluate(async (shots) => {
    const [a, b] = await Promise.all(shots.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    }));
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 72) n++;
    return (n * 400) / a.length;
  }, [before, covered].map((s) => `data:image/png;base64,${s.toString('base64')}`));
  await probe.close();
  assert.ok(off < 4, `the desk opens on a picture of the page (${off.toFixed(1)}% differs)`);
  await page.waitForFunction(() => window.__desk?.idle?.(), null, { timeout: 45000 });
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, -900);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__desk.exit());
  await page.waitForFunction(() => !document.documentElement.classList.contains('is-3d'), null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => scrollY), y, 'back where the visitor left, even after using the wheel in the desk');
  console.log('PASS into the 3D desk and back');
  await close();
}

/* Frame times while the wheel carries the page from top to bottom. */
async function perf() {
  const { page, close } = await open({ deviceScaleFactor: 1.25 });
  await page.waitForTimeout(1500);
  // Clear of the links: hovering View in 3D starts loading the desk, which is a different test.
  await page.mouse.move(1150, 640);
  const recording = page.evaluate(() => new Promise((resolve) => {
    const gaps = []; let last = performance.now(); const t0 = last;
    const step = (now) => {
      const scene = [...document.querySelectorAll('.scene')].findLast((el) => el.getBoundingClientRect().top < innerHeight * 0.5);
      gaps.push([now - last, scene?.dataset.scene ?? 'top']); last = now;
      if (now - t0 < 20000) requestAnimationFrame(step); else resolve(gaps.slice(2));
    };
    requestAnimationFrame(step);
  }));
  for (let i = 0; i < 112; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(140); }
  const all = await recording;
  for (const name of ['all', ...new Set(all.map((g) => g[1]))]) {
    const gaps = all.filter((g) => name === 'all' || g[1] === name).map((g) => g[0]).sort((a, b) => a - b);
    const pick = (q) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))].toFixed(1);
    console.log(`${name.padEnd(10)} ${String(gaps.length).padStart(5)} frames  median ${pick(0.5)}ms  95% ${pick(0.95)}ms  worst ${gaps.at(-1).toFixed(0)}ms  over 34ms: ${gaps.filter((g) => g > 34).length}`);
  }
  await close();
}

const part = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'all';
try {
  if (process.argv.includes('--perf')) await perf();
  else if (part === 'scenes') await Promise.all([scenes({}, 'desktop'), scenes({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'phone')]);
  else if (part === 'rest') { await Promise.all([around(), sideways()]); await desk(); }
  else {
    await Promise.all([
      scenes({}, 'desktop'),
      scenes({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'phone'),
    ]);
    await Promise.all([around(), sideways()]);
    await desk();
    console.log('PASS the scenes');
  }
} finally {
  await browser.close();
}
