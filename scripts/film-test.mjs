/* The home page's film (src/site/film), against `npm run dev` or a build:
   node scripts/film-test.mjs [--url http://127.0.0.1:5199] [--perf] [--part desktop|phone|rest|stops|moving|desk]
   The parts don't depend on each other, so they can run side by side. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PLACES, STOPS } from '../src/site/film/timing.js';

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const url = arg('--url', 'http://127.0.0.1:5199');
const part = arg('--part', 'all');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// Where each scene is, in screens of scrolling.
const LONG = PLACES;
// A moment when each scene's words are up, and one when they aren't.
const WORDS = { opening: [0, 0.6], lingua: [0.6, 0.1], qualcomm: [0.23, 0.5], verg: [0.55, 0.1], mil: [0.52, 0.1], edgeai: [0.6, 0.1], fci: [0.45, 0.1] };

async function open(options = {}, { film = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Only this site's own: a network that blocks Google's fonts isn't its fault.
  const ours = (from) => !from || new URL(from, url).origin === new URL(url).origin;
  page.on('console', (m) => { if (m.type() === 'error' && ours(m.location().url)) errors.push(`${m.text()} ${m.location().url}`); });
  await page.goto(url);
  if (film) await page.waitForSelector('.film-view.is-playing', { state: 'attached', timeout: 30000 });
  await page.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  await page.waitForTimeout(700);
  return { page, close: async () => { assert.deepEqual(errors, [], 'no browser errors'); await context.close(); } };
}
/* Go to a moment of a scene, and wait for its own frame rather than a neighbour's. */
const to = async (page, scene, t, wait = 350) => {
  await page.evaluate(([[from, long], t]) => {
    const vh = document.querySelector('.film-stage').clientHeight;
    window.scrollTo({ top: (from + long * t) * vh, behavior: 'instant' });
  }, [LONG[scene], t]);
  await page.waitForTimeout(wait);
};
/* A coarse picture of the canvas, to tell two moments apart. */
const look = (page) => page.evaluate(() => {
  const small = document.createElement('canvas');
  small.width = 96; small.height = 60;
  const ctx = small.getContext('2d');
  window.dispatchEvent(new Event('film:draw'));
  ctx.drawImage(document.querySelector('.film-canvas'), 0, 0, 96, 60);
  return [...ctx.getImageData(0, 0, 96, 60).data];
});
/* How much each row of the picture changes from the one above, and how far down
   one such list has to move to be the other. */
const edges = (page, blue) => page.evaluate((blue) => {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 180;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  window.dispatchEvent(new Event('film:draw'));
  ctx.drawImage(document.querySelector('.film-canvas'), 0, 0, 320, 180);
  const { data } = ctx.getImageData(0, 0, 320, 180);
  // Of the light and dark in it, or only of what's blue (shadows aren't).
  const at = (x, y) => { const k = (y * 320 + x) * 4; return blue ? Math.min(90, Math.max(0, data[k + 2] - data[k] - 20)) : data[k] + data[k + 1] + data[k + 2]; };
  return Array.from({ length: 179 }, (_, y) => { let n = 0; for (let x = 0; x < 320; x++) n += Math.abs(at(x, y + 1) - at(x, y)); return n; });
}, blue);
function shift(a, b) {
  const like = (d) => { let ab = 0; let aa = 0; let bb = 0; for (let i = 20; i < 159; i++) { ab += a[i] * b[i + d]; aa += a[i] ** 2; bb += b[i + d] ** 2; } return ab / Math.sqrt(aa * bb); };
  return Array.from({ length: 41 }, (_, i) => i - 20).sort((p, q) => like(q) - like(p))[0];
}
const differ = (a, b, by = 10) => a.filter((v, i) => Math.abs(v - b[i]) > by).length / a.length; // share that changed

async function plays(options, label) {
  const { page, close } = await open(options);
  assert.deepEqual(await page.evaluate(() => { scrollTo(200, 0); const e = document.documentElement; return [e.scrollWidth - innerWidth, scrollX, innerWidth - e.clientWidth]; }), [0, 0, 0], 'nothing sticks out sideways, and no scrollbar shows');
  const intro = await page.evaluate(() => {
    const inside = (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; };
    return [...document.querySelectorAll('.film-intro p, .film-intro nav, .nav')].every(inside);
  });
  assert.ok(intro, 'the introduction and its links are on the first screen');
  console.log(`PASS the first screen (${label})`);

  for (const scene of Object.keys(LONG)) {
    const looks = [];
    await to(page, scene, 0.15, 900);
    for (const t of [0.15, 0.35, 0.55, 0.75, 0.92]) { await to(page, scene, t, 450); looks.push(await look(page)); }
    for (let i = 1; i < looks.length; i++) assert.ok(differ(looks[i - 1], looks[i]) > 0.02, `${scene} moves between moments ${i - 1} and ${i}`);
  }
  console.log(`PASS every scene plays (${label})`);

  for (const [scene, [t, away]] of Object.entries(WORDS)) {
    await to(page, scene, t);
    await page.waitForFunction((s) => document.querySelector(`[data-words="${s}"]`).classList.contains('is-on'), scene, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(150);
    const box = await page.evaluate((s) => {
      const el = document.querySelector(`[data-words="${s}"]`);
      const r = el.getBoundingClientRect();
      const texts = [...el.querySelectorAll('.word > span')].every((w) => getComputedStyle(w).transform === 'none');
      return { on: getComputedStyle(el).opacity === '1' && el.classList.contains('is-on'), fits: r.top > 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, texts };
    }, scene);
    assert.deepEqual(box, { on: true, fits: true, texts: true }, `${scene}: its words are up and fit`);
    await to(page, scene, away);
    await page.waitForFunction((s) => getComputedStyle(document.querySelector(`[data-words="${s}"]`)).opacity === '0', scene, { timeout: 4000 }).catch(() => {});
    assert.equal(await page.evaluate((s) => getComputedStyle(document.querySelector(`[data-words="${s}"]`)).opacity, scene), '0', `${scene}: and gone later`);
  }
  console.log(`PASS every scene's words come and go (${label})`);

  // The parts of the message leave from their words and land in the event.
  const gap = () => page.evaluate(() => [...document.querySelectorAll('.flier')].map((f) => {
    const at = document.querySelector('.film-message').dataset.at === 'said' ? 'part' : 'slot';
    const a = f.getBoundingClientRect();
    const b = document.querySelector(`[data-${at}="${f.dataset.flier}"]`).getBoundingClientRect();
    return Math.max(Math.abs(a.left - b.left), Math.abs(a.top + a.bottom - b.top - b.bottom) / 2);
  }));
  await to(page, 'qualcomm', 0.81);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.film-said > span')].every((s) => Number(getComputedStyle(s).opacity) > 0.98)), 'the whole message has been said');
  const wait = await gap();
  assert.ok(wait.every((g) => g < 1.5), `the parts wait on their words (${wait.map((g) => g.toFixed(1))} px off)`);
  for (const t of [0.834, 0.842, 0.85, 0.858, 0.866]) {
    await to(page, 'qualcomm', t, 200);
    const crossed = await page.evaluate(() => {
      // The letters, not the space above and below them.
      const at = [...document.querySelectorAll('.flier')].map((f) => { const r = f.getBoundingClientRect(); return { name: f.dataset.flier, l: r.left, r: r.right, t: r.top + r.height * 0.22, b: r.bottom - r.height * 0.22 }; });
      return at.flatMap((a, i) => at.slice(i + 1).filter((c) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > 3 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 3).map((c) => `${a.name} over ${c.name}`));
    });
    assert.deepEqual(crossed, [], `the parts keep clear of each other on the way, at ${t}`);
  }
  await to(page, 'qualcomm', 0.9);
  assert.ok((await gap()).every((g) => g < 1.5), 'and land in the event');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.film-event').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), 'which fits');
  console.log(`PASS the message becomes an event (${label})`);

  // The last card brings the last words with it, on its back.
  const card = () => page.evaluate(() => {
    const el = document.querySelector('.film-end');
    const r = el.querySelector('h2').getBoundingClientRect();
    return { o: Number(getComputedStyle(el).opacity), w: r.width, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
  });
  await to(page, 'fci', 0.7);
  assert.equal((await card()).o, 0, 'nothing is written on the card before it turns over');
  const sizes = [];
  for (const t of [0.81, 0.85, 0.9, 0.99]) { await to(page, 'fci', t); const c = await card(); assert.ok(c.o > 0.95 && c.inside, `the words are on the card and on the screen at ${t}`); sizes.push(c.w); }
  assert.ok(sizes.every((w, i) => !i || w > sizes[i - 1] * 1.02), `and come closer with it (${sizes.map(Math.round)})`);
  console.log(`PASS the last words come up on the card (${label})`);

  await page.evaluate(() => window.scrollTo({ top: 1e7, behavior: 'instant' }));
  await page.waitForTimeout(700);
  const end = await look(page);
  const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number));
  assert.ok(end.every((v, i) => i % 4 === 3 || Math.abs(v - paper[i % 4]) < 5), 'the picture has become the page');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.film-end h2').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight && getComputedStyle(document.querySelector('.film-end')).opacity === '1'; }), 'with the last words on it');
  console.log(`PASS the ending (${label})`);
  await close();
}

async function around() {
  const { page, close } = await open();
  await page.mouse.move(120, 700);
  await page.waitForTimeout(1200);
  const left = await look(page);
  await page.mouse.move(1300, 160);
  await page.waitForTimeout(1500);
  assert.ok(differ(left, await look(page)) > 0.1, 'the light follows the pointer');
  console.log('PASS the light follows the pointer');

  await page.mouse.wheel(0, 600);
  const path = await page.evaluate(() => new Promise((resolve) => {
    const ys = []; const t0 = performance.now();
    const step = () => { ys.push(scrollY); if (performance.now() - t0 < 1900) requestAnimationFrame(step); else resolve(ys); };
    step();
  }));
  assert.ok(Math.abs(path.at(-1) - 600) < 4 && new Set(path.map(Math.round)).size > 25, `the wheel glides (to ${path.at(-1)})`);
  console.log('PASS the wheel glides');

  await to(page, 'opening', 0);
  await page.focus('[data-words="lingua"] a');
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.querySelector('[data-words="lingua"]').classList.contains('is-on')), 'tabbing to a scene goes to it');
  await page.evaluate(() => window.scrollTo({ top: 1e7, behavior: 'instant' }));
  await page.waitForTimeout(400);
  await page.click('.film-end a[href="#work"]');
  await page.waitForFunction(() => !document.querySelector('.film') && scrollY === 0);
  await page.goBack();
  await page.waitForSelector('.film-view.is-playing', { state: 'attached', timeout: 30000 });
  assert.equal(await page.locator('.film-canvas').count(), 1, 'one film at a time');
  console.log('PASS leaving for work and coming back');
  // Turning a tablet changes to the other film.
  await page.setViewportSize({ width: 800, height: 1200 });
  await page.waitForSelector('.film[data-shape="tall"] .film-view.is-playing', { state: 'attached', timeout: 30000 });
  console.log('PASS turning the screen');
  await close();

  // One scene has to become the next without two of anything: whatever the
  // window crops, it crops the same on both sides of the join.
  const { JOINS } = await import('../src/site/film/framing.js');
  for (const size of [{ width: 1536, height: 730 }, { width: 1200, height: 900 }]) {
    const wide = await open({ viewport: size });
    for (const scene of ['lingua', 'mil']) {
      const next = Object.keys(LONG)[Object.keys(LONG).indexOf(scene) + 1];
      const tops = [];
      for (const [name, t] of [[scene, 1 - (JOINS.wide[scene].long ?? 0.035)], [next, 0]]) { await to(wide.page, name, t + (t ? 0 : 0.0005), 900); tops.push(await edges(wide.page, scene === 'mil')); }
      const off = shift(tops[0], tops[1]);
      assert.ok(Math.abs(off) <= 1, `${scene} ends where ${next} starts at ${size.width}x${size.height} (${off} of 180 rows out)`);
    }
    await wide.close();
  }
  console.log('PASS scenes meet where they join');

  const calm = await open({ reducedMotion: 'reduce' }, { film: false });
  assert.equal(await calm.page.locator('.film-canvas').count(), 0, 'reduced motion gets pictures, not the film');
  const seen = new Set();
  for (const [scene, [t]] of Object.entries(WORDS)) {
    await to(calm.page, scene, t);
    seen.add(await calm.page.evaluate(() => document.querySelector('.film-view img').currentSrc));
  }
  assert.equal(seen.size, 7, 'one for each scene');
  assert.ok(await calm.page.evaluate(() => document.querySelector('.film-view img').naturalWidth > 0), 'and they load');
  await calm.close();
  console.log('PASS reduced motion');

  const side = await open({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  assert.ok(await side.page.evaluate(() => { const a = document.querySelector('.film-intro').getBoundingClientRect(); return a.top > document.querySelector('.nav').getBoundingClientRect().height * 0.6 && a.bottom <= innerHeight; }), 'the introduction clears the top bar');
  await side.close();
  console.log('PASS a phone on its side');
}

/* Between two frames, where nearly all of scrolling is, the picture has to be as
   sharp as the frames themselves. It's caught halfway while the page creeps, and
   compared with the same spot once it has settled. Only the dev server says which
   moment is up (`__film`), so against a build this only looks at sharpness. */
async function moving() {
  const { page, close } = await open({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
  const kept = [];
  for (const [scene, t] of [['lingua', 0.3], ['lingua', 0.62], ['qualcomm', 0.3], ['qualcomm', 0.53], ['qualcomm', 0.72], ['verg', 0.4], ['mil', 0.55], ['edgeai', 0.6], ['fci', 0.4]]) {
    await to(page, scene, t, 1600);
    const seen = await page.evaluate(async () => {
      const canvas = document.querySelector('.film-canvas');
      const copy = document.createElement('canvas');
      copy.width = canvas.width; copy.height = canvas.height;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      const detail = () => {
        window.dispatchEvent(new Event('film:draw'));
        ctx.drawImage(canvas, 0, 0);
        const { data, width: w, height: h } = ctx.getImageData(0, 0, copy.width, copy.height);
        let sum = 0;
        for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) {
          const k = (y * w + x) * 4 + 1;
          const edge = Math.abs(4 * data[k] - data[k - 4] - data[k + 4] - data[k - 4 * w] - data[k + 4 * w]);
          if (edge > 24) sum += edge;
        }
        return sum;
      };
      const from = scrollY;
      let best = null;
      for (let i = 0; i < 44; i++) {
        window.scrollTo({ top: from + i * 0.6, behavior: 'instant' });
        await new Promise((r) => { requestAnimationFrame(r); });
        const film = window.__film;
        const off = film ? Math.abs((film.target * film.cut) % 1 - 0.5) : i === 40 ? 0 : 1;
        if (i > 22 && (!best || off < best.off - 0.03)) best = { off, film: film && { ...film }, creeping: detail() };
      }
      await new Promise((r) => { setTimeout(r, 800); });
      return { ...best, settled: detail() };
    });
    if (seen.film) {
      assert.equal(seen.film.shown, seen.film.target, `${scene} at ${t}: the very moment is up, not a neighbour`);
      if (seen.film.cut > 1 && seen.film.version !== 'small') assert.equal(seen.film.fine, 1, `${scene} at ${t}: from the frames in between`);
    }
    kept.push([`${scene} ${t}`, seen.creeping / seen.settled]);
  }
  console.log(`detail while moving, against standing still: ${kept.map(([where, s]) => `${where} ${Math.round(s * 100)}%`).join(', ')}`);
  for (const [where, share] of kept) assert.ok(share > 0.75 && share < 1.35, `${where}: as sharp moving as still (${Math.round(share * 100)}%)`);
  console.log('PASS as sharp moving as still');
  await close();
}

/* However hard the scroll, it comes to rest at the next moment worth seeing. */
async function halts() {
  const moments = Object.entries(STOPS).flatMap(([name, list]) => list.map((t) => PLACES[name][0] + PLACES[name][1] * t));
  const at = (page) => page.evaluate(() => scrollY / document.querySelector('.film-stage').clientHeight);
  const near = (y, want, what) => assert.ok(Math.abs(y - want) < 0.02, `${what}: at ${y.toFixed(2)}, not ${want.toFixed(2)}`);
  const { page, close } = await open();
  await page.mouse.move(700, 400);
  // Once through first: a scene still arriving can hold up these made-up flicks
  // halfway, which a hand can't be.
  for (const name of ['lingua', 'qualcomm', 'verg']) for (const t of [0.1, 0.5, 0.9]) await to(page, name, t, 500);
  await to(page, 'opening', 0, 900);
  const flick = async (dir) => { for (let i = 0; i < 50; i++) { await page.mouse.wheel(0, dir * (i < 6 ? 90 + i * 60 : Math.max(1, 390 * Math.exp(-(i - 6) / 11)))); await page.waitForTimeout(8); } await page.waitForTimeout(1500); };
  for (const y of moments.slice(0, 4)) { await flick(1); near(await at(page), y, 'a hard flick down'); }
  for (const y of moments.slice(1, 3).reverse()) { await flick(-1); near(await at(page), y, 'and back up'); }
  // Between two of them it stays where it's left.
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(1800);
  const free = await at(page);
  assert.ok(moments.every((y) => Math.abs(y - free) > 0.05), `it can rest in between (${free.toFixed(2)})`);
  await close();
  console.log('PASS a flick stops at every moment');

  const phone = await open(PHONE);
  const touch = await phone.page.context().newCDPSession(phone.page);
  const swipe = async (step, pause, still) => {
    const finger = (y) => [{ x: 200, y, id: 1 }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger(720) });
    for (let i = 1; i <= 10; i++) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: finger(720 - i * step) }); await phone.page.waitForTimeout(pause); }
    await phone.page.waitForTimeout(still);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await phone.page.waitForTimeout(2200);
    return at(phone.page);
  };
  const [first] = moments;
  await phone.page.evaluate((y) => window.scrollTo({ top: y * document.querySelector('.film-stage').clientHeight, behavior: 'instant' }), first - 0.8);
  await phone.page.waitForTimeout(500);
  near(await swipe(52, 8, 0), first, 'a hard swipe');
  const slow = await swipe(20, 30, 150);
  assert.ok(slow - first > 0.15 && slow - first < 0.35, `a slow one goes as far as the finger (${(slow - first).toFixed(2)})`);
  await phone.close();
  console.log('PASS and so does a swipe');
}

async function desk() {
  const { page, close } = await open();
  await to(page, 'lingua', 0.6, 900);
  const y = await page.evaluate(() => scrollY);
  const before = await page.screenshot();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('desk:open', { detail: {} })));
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
  assert.ok(off < 5, `the desk opens on a picture of the page (${off.toFixed(1)}% differs)`);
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
  await page.waitForTimeout(3000);
  await page.mouse.move(1150, 640);
  const recording = page.evaluate((LONG) => new Promise((resolve) => {
    const gaps = []; let last = performance.now(); const t0 = last;
    const vh = document.querySelector('.film-stage').clientHeight;
    const step = (now) => {
      const y = scrollY / vh;
      gaps.push([now - last, Object.keys(LONG).findLast((k) => y >= LONG[k][0])]); last = now;
      if (now - t0 < 32000) requestAnimationFrame(step); else resolve(gaps.slice(2));
    };
    requestAnimationFrame(step);
  }), LONG);
  for (let i = 0; i < 170; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(150); }
  const all = await recording;
  for (const name of ['all', ...new Set(all.map((g) => g[1]))]) {
    const gaps = all.filter((g) => name === 'all' || g[1] === name).map((g) => g[0]).sort((a, b) => a - b);
    const pick = (q) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))].toFixed(1);
    console.log(`${name.padEnd(10)} ${String(gaps.length).padStart(5)} frames  median ${pick(0.5)}ms  95% ${pick(0.95)}ms  worst ${gaps.at(-1).toFixed(0)}ms  over 34ms: ${gaps.filter((g) => g > 34).length}`);
  }
  await close();
}

const PARTS = { desktop: () => plays({}, 'desktop'), phone: () => plays(PHONE, 'phone'), rest: around, stops: halts, moving, desk };
let failed = false;
try {
  if (process.argv.includes('--perf')) await perf();
  else if (PARTS[part]) await PARTS[part]();
  else {
    await Promise.all([PARTS.desktop(), PARTS.phone(), PARTS.rest()]);
    await PARTS.stops();
    await PARTS.moving();
    await PARTS.desk();
    console.log('PASS the film');
  }
} catch (error) {
  failed = true;
  console.error(error);
}
// Closing a browser that still holds a GPU can hang on Windows.
await Promise.race([browser.close(), new Promise((r) => { setTimeout(r, 4000); })]);
process.exit(failed ? 1 : 0);
