/* Photographs the cards floating in the hero of linguaclassroom.com, each flat
   and sharp, for lingua.py: node film/cards.mjs. The slab's edge is modelled, so
   this is the face alone, with its words at full strength and the quiz answered. */
import fs from 'node:fs';
import { chromium } from 'playwright';

setTimeout(() => process.exit(1), 55000).unref();
const out = 'film/cache/tex';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 7 })).newPage();
await p.goto('https://linguaclassroom.com/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
await p.evaluate(() => [...document.querySelectorAll('section button')].find((x) => /Deutsch/.test(x.innerText)).click()); await p.waitForTimeout(700);
const list = await p.evaluate(() => {
  const s = document.querySelector('section'); const keys = { RECORDING: 'recorder', LIVE: 'call', DEUTSCH: 'quiz', RUBRIC: 'rubric', LISTENING: 'listening', WRITING: 'writing', READING: 'reading' };
  const stage = document.createElement('div'); stage.id = 'stage'; stage.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;'; const done = {};
  for (const e of s.querySelectorAll('button')) { const t = e.innerText.toUpperCase(); const k = Object.keys(keys).find((x) => t.includes(x)); if (!k || done[keys[k]]) continue;
    const c = e.cloneNode(true); let card = [...c.querySelectorAll('span')].find((x) => /border-\[3px\]/.test(x.className)); if (!card) continue;
    card.style.boxShadow = 'none'; card.style.borderRadius = '0'; card.style.width = e.offsetWidth + 'px'; card.style.position = 'absolute'; card.style.left = '20px'; card.style.top = '20px'; card.style.display = getComputedStyle(e.querySelector('span')).display === 'flex' ? 'flex' : card.style.display;
    const hold = document.createElement('div'); hold.dataset.k = keys[k]; hold.style.cssText = 'position:absolute;inset:0;display:none;font-family:' + getComputedStyle(e).fontFamily + ';text-align:' + getComputedStyle(e).textAlign; hold.append(card); stage.append(hold); done[keys[k]] = 1; }
  for (const e of stage.querySelectorAll('*')) { e.style.opacity = '1'; }
  document.body.append(stage); for (const e of stage.querySelectorAll('*')) { const c = getComputedStyle(e).color.match(/[\d.]+/g); if (/^(rgba|lab|oklab|color)/.test(getComputedStyle(e).color) && !e.closest('[data-k=call]')) e.style.color = '#2D2D2D'; else if (e.closest('[data-k=call]') && /\//.test(getComputedStyle(e).color)) e.style.color = '#d6dae2'; } const st = document.createElement('style'); st.textContent = '#stage *{animation:none!important;transition:none!important}'; document.head.append(st); return Object.keys(done); });
const sizes = {};
for (const k of list) {
  await p.evaluate((k) => document.querySelectorAll('#stage > div').forEach((d) => { d.style.display = d.dataset.k === k ? 'block' : 'none'; }), k);
  await p.waitForTimeout(250);
  const box = await p.evaluate((k) => { const r = document.querySelector(`#stage > [data-k="${k}"]`).firstElementChild.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, k);
  sizes[k] = [box.width, box.height]; await p.screenshot({ path: `${out}/card_${k}.png`, clip: box });
}
fs.writeFileSync(`${out}/cards.json`, JSON.stringify(sizes)); console.log(JSON.stringify(sizes)); await b.close(); process.exit(0);
