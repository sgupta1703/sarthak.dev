import { useEffect, useRef } from 'react';
import { CONTACT, EXPERIENCE, PROFILE, SCENES } from '../../content/portfolio.js';
import createPlayer, { hasFilm, ORDER, REST, still } from './player.js';
import { STOPS, TIMING } from './timing.js';
import { joinOf } from './framing.js';
import { onto } from './card.js';
import curtain from './loading.js';
import { gliding, jumpTo, onFrame, position, setStops } from '../glide.js';
import './film.css';

/* The home page: a film that plays as you scroll. It opens on the name, cast in
   plaster with the sun wherever the cursor is, and goes through a scene per job,
   each turning into the next: the quetzal's feathers fill the picture, a card
   turns over and is a chip, the chip's blocks are screens, their sky is water,
   sonar rings are a radio's, and the last index card is the page itself.

   The pictures are rendered ahead of time (film/, in Blender) and drawn by
   player.js on one canvas that stays put. This file maps the scroll position to
   a moment of a scene, and brings the words in and out with it. The words are
   ordinary text over the picture; nothing you read is part of the film except
   the names on the letters and the chip.
 */
/* Within Qualcomm's scene: the waveform standing on the silicon turns into words
   (as its bars go down: SAID in film/qualcomm.py), then the ones that matter move
   to a calendar. */
const SPOKEN = [0.705, 0.79];
const SORTED = [0.826, 0.876];
// Whose turn it is to leave: title, day, time, place. Whoever has the clearer way
// goes first, so none of them crosses another.
const TURNS = { wide: [1, 0, 0, 2], tall: [2, 0, 3, 1] };
const HUSH = 0.5; // how far the silicon dims while words cross it
const FADE = 0.4; // screens of scrolling after the last frame
const DAWN = 2200; // ms the sun takes to swing round once the page has loaded
const SUNRISE = [0.98, 1]; // and where on the picture it starts: low, on the right

/* What gives when a machine can't keep up, in order: the finer way of reading
   the pictures (`crisp`), the picture's sharpness, then the film's size and its
   extra frames, then the film (stills instead). */
const RATIO = [1, 1, 0.8, 0.62, 0.5];
// Kept for the visit, so coming back from another page doesn't start over.
const remembered = () => { try { return Number(sessionStorage.getItem('film-ease')) || 0; } catch { return 0; } };
const remember = (level) => { try { sessionStorage.setItem('film-ease', String(level)); } catch { /* storage is blocked: learn it again */ } };

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => x * x * (3 - 2 * x);
const seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
const external = { target: '_blank', rel: 'noopener' };
const inDesk = () => document.documentElement.classList.contains('is-3d');
const jobOf = (id) => EXPERIENCE.find((e) => e.id === id);
const shapeNow = () => (window.innerWidth / window.innerHeight < 0.92 ? 'tall' : 'wide');
const figure = (s) => s.text ?? `${s.value.toLocaleString('en-US')}${s.suffix ?? ''}`;

/* Words that arrive one after another. Screen readers get the sentence whole. */
function Words({ children, as: Tag = 'span', className = '' }) {
  return (
    <Tag className={`words ${className}`.trim()}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {children.split(' ').map((w, i) => <span className="word" key={i}><span>{w}</span>{' '}</span>)}
      </span>
    </Tag>
  );
}

function Caption({ scene, id, stats = [], shows }) {
  const job = jobOf(id);
  return (
    <section className="film-words film-caption" data-words={scene} aria-label={job.org}>
      <p className="film-role">
        {job.url ? <a href={job.url} {...external}>{job.org}</a> : <span>{job.org}</span>}
        {`, ${job.role}, ${job.period}`}
      </p>
      <Words as="h2">{job.headline}</Words>
      {stats.length > 0 && (
        <dl className="film-stats">
          {stats.map((i) => <div key={i}><dd>{figure(job.stats[i])}</dd><dt>{job.stats[i].label}</dt></div>)}
        </dl>
      )}
      <p className="sr-only">{shows}</p>
    </section>
  );
}

/* What the voice says, and the calendar its parts end up in. The parts are drawn
   once more (`.flier`) to travel from one to the other. The section above already
   says all this to a screen reader. */
function Message({ parts }) {
  const part = (role) => parts.find((p) => p[1] === role)?.[0];
  return (
    <div className="film-message" aria-hidden="true">
      <i className="film-shade film-shade-said" />
      <p className="film-said">
        {parts.map(([text, role], i) => <span key={i} data-part={role && role !== 'tight' ? role : undefined} className={role === 'tight' ? 'tight' : undefined}>{text}</span>)}
      </p>
      <div className="film-event">
        <b data-slot="day">{part('day')}</b>
        <span className="film-hour">11 am</span>
        <span className="film-hour"><b data-slot="time">{part('time')}</b></span>
        <div className="film-booked">
          <i />
          <b data-slot="title">{part('title')}</b>
          <b data-slot="place">{part('place')}</b>
        </div>
        <span className="film-hour">1 pm</span>
      </div>
      {['title', 'day', 'time', 'place'].map((role) => <span className="flier" data-flier={role} key={role}>{part(role)}</span>)}
    </div>
  );
}

function useFilm(host) {
  useEffect(() => {
    const root = host.current;
    // The copy of home that fades out as you leave it doesn't need a second film.
    if (!root || root.closest('.page-ghost')) return undefined;
    const site = root.closest('.site');
    const stage = root.querySelector('.film-stage');
    const view = root.querySelector('.film-view');
    const hint = root.querySelector('.film-hint');
    const canvasOf = () => view.querySelector('canvas');
    const plain = () => { player?.destroy(); player = null; canvasOf()?.remove(); view.classList.remove('is-playing'); dirty = true; };
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const thrifty = !!navigator.connection?.saveData;
    const words = Object.fromEntries([...root.querySelectorAll('[data-words]')].map((el) => [el.dataset.words, {
      el, list: [...el.querySelectorAll('.word > span')], rest: [...el.querySelectorAll('.film-role, .film-stats')], shown: -1,
    }]));
    const message = root.querySelector('.film-message');
    const said = message && [...message.querySelectorAll('.film-said > span')];
    const event = message?.querySelector('.film-event');
    const shade = message?.querySelector('.film-shade-said');
    const booked = event?.querySelector('.film-booked > i');
    const last = root.querySelector('.film-end');
    const fliers = message && [...message.querySelectorAll('.flier')].map((el) => ({ el, role: el.dataset.flier }));

    let gone = false;
    const screen = curtain();
    let risen = screen ? null : -1e9; // when the loading screen went
    // Where the film is. A glide is smooth already and it keeps right up with
    // that; a finger or a key leaves steps, which trailing by a moment rounds
    // off. `rest` is how settled it is on a whole frame, once it stops.
    const reel = { y: null, now: 0, rest: 1, stopped: 0 };
    let player = null;
    let vh = 1;
    let vw = 1;
    let starts = {};
    let end = 0;
    let dirty = true;
    let played = false;
    let blank = false;
    let drawn = false; // the message, unseen
    let spoken = null; // how far it is
    let shape = shapeNow();
    let sheet = { x: 0, y: 0 }; // the calendar
    // The screen's own pace, learnt from the first second, and how often it's
    // been missed since.
    const pace = { tick: 1000 / 60, gap: 1000 / 60, seen: [], late: 0, count: 0, level: remembered(), last: 0, idle: 0 };
    const light = { x: 0, y: 0, tx: 0, ty: 0, mine: 0, seen: 0 };

    function begin() {
      shape = shapeNow();
      root.dataset.shape = shape;
      [light.x, light.y] = REST;
      [light.tx, light.ty] = REST;
      view.querySelector('img').src = still(shape, 'opening');
      if (calm || thrifty || !hasFilm(shape)) return;
      // A lost WebGL context can't be used again, so each film gets a new canvas.
      canvasOf()?.remove();
      const canvas = document.createElement('canvas');
      canvas.className = 'film-canvas';
      view.append(canvas);
      try {
        player = createPlayer(canvas, shape, {
          onLit: () => { dirty = true; },
          onFrame: () => { dirty = true; },
          onFail: plain,
        });
        if (pace.level > 0 && player) player.crisp = false;
        if (pace.level > 2) player?.ease();
      } catch { player = null; }
      if (!player) canvas.remove();
    }

    function measure() {
      if (gone) return;
      const was = shape;
      vw = stage.clientWidth;
      vh = stage.clientHeight;
      if (shapeNow() !== was) { player?.destroy(); player = null; played = false; view.classList.remove('is-playing'); begin(); }
      let y = root.offsetTop;
      for (let e = root.offsetParent; e; e = e.offsetParent) y += e.offsetTop;
      starts = {};
      for (const name of ORDER) { starts[name] = y; y += TIMING[name].long * vh; }
      end = y;
      setStops(Object.entries(STOPS).flatMap(([name, list]) => list.map((t) => starts[name] + t * TIMING[name].long * vh)));
      if (player) {
        // Finer than the pictures themselves would only cost time.
        const h = view.clientHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, Math.max(1, (shape === 'wide' ? 1920 : 1080) / vw)) * RATIO[pace.level];
        player.resize(Math.round(vw * ratio), Math.round(h * ratio));
      }
      if (message) plan();
      dirty = true;
    }

    /* Where each part of the message starts and lands. */
    function plan() {
      // Words still arriving sit a little low; measure them where they'll be.
      spoken = null;
      said.forEach((el) => { el.style.transform = 'none'; });
      event.style.transform = 'none';
      const box = message.getBoundingClientRect();
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }; };
      sheet = rect(event);
      for (const f of fliers) {
        const from = message.querySelector(`[data-part="${f.role}"]`);
        const to = message.querySelector(`[data-slot="${f.role}"]`);
        const size = getComputedStyle(to);
        Object.assign(f.el.style, { font: size.font, letterSpacing: size.letterSpacing, whiteSpace: 'nowrap' });
        // A part that wraps in the sentence starts from its first line.
        const lines = [...from.getClientRects()];
        const a = lines.length ? { x: lines[0].left - box.left, y: lines[0].top - box.top, h: lines[0].height } : rect(from);
        f.b = rect(to);
        f.k = parseFloat(getComputedStyle(from).fontSize) / parseFloat(size.fontSize);
        // The two set their lines differently: it's the letters that must match.
        f.a = { x: a.x, y: a.y + (a.h - f.b.h * f.k) / 2 };
        f.lines = lines.length;
      }
    }

    function place(y) {
      const name = ORDER.findLast((n) => y >= starts[n]) ?? ORDER[0];
      return { name, t: clamp((y - starts[name]) / (TIMING[name].long * vh)) };
    }

    function show(name, on, leave) {
      const w = words[name];
      if (!w) return;
      const o = on * (1 - leave);
      const key = Math.round(on * 400) * 1000 + Math.round(leave * 400);
      if (key === w.shown) return;
      w.shown = key;
      // Unseen, not hidden: a screen reader or the tab key can still get to it.
      w.el.style.opacity = o > 0.002 ? (1 - leave).toFixed(3) : '0';
      w.el.style.transform = leave ? `translateY(${(-leave * 28).toFixed(1)}px)` : 'none';
      w.el.classList.toggle('is-on', o > 0.5);
      const n = w.list.length;
      w.list.forEach((el, i) => {
        const p = ease(clamp(on * (1 + n * 0.12) - i * 0.12));
        el.style.transform = p < 1 ? `translateY(${((1 - p) * 105).toFixed(1)}%)` : 'none';
      });
      w.rest.forEach((el) => { el.style.opacity = seg(on, 0.35, 1).toFixed(3); });
    }

    function speak(t) {
      const heard = clamp((t - SPOKEN[0]) / (SPOKEN[1] - SPOKEN[0]));
      const move = clamp((t - SORTED[0]) / (SORTED[1] - SORTED[0]));
      // Up, if not to be seen, from the first time anyone stops to look at this
      // scene: painting it takes a moment, and while nothing moves there is one.
      drawn ||= t > 0.15 && reel.rest >= 1;
      const on = t > (drawn ? 0.15 : SPOKEN[0] - 0.01) && t <= 1;
      const now = on ? heard + move : -1;
      if (now === spoken) return;
      spoken = now;
      message.style.visibility = on ? 'visible' : 'hidden';
      message.dataset.at = move >= 1 ? 'done' : move > 0 ? 'event' : 'said';
      if (!on) return;
      said.forEach((el, i) => {
        const p = seg(heard * (said.length + 0.2), i, i + 1.2);
        const kept = !!el.dataset.part;
        const drop = kept ? (move > 0 ? 0 : 1) : 1 - seg(t, SORTED[0] - 0.008, SORTED[0] + 0.01);
        el.style.opacity = (p * drop).toFixed(3);
        el.style.transform = p < 1 ? `translateY(${((1 - p) * 14).toFixed(1)}px)` : 'none';
      });
      const come = seg(move, 0, 0.4);
      fliers.forEach((f, i) => {
        const p = ease(clamp(move * 1.5 - TURNS[shape][i] * 0.16));
        f.el.style.opacity = move > 0 ? 1 : 0;
        const k = lerp(f.k, 1, p);
        // A slight arc, so the parts lift off rather than slide. On a phone the
        // calendar comes up right where they are, and there's no room for one.
        const y = lerp(f.a.y, f.b.y, p) - (shape === 'tall' ? 0 : Math.sin(p * Math.PI) * vh * 0.05);
        const x = lerp(f.a.x, f.b.x, p);
        // Dark ink once it's over the calendar's paper.
        f.el.classList.toggle('is-home', come > 0.45 && x + f.b.w * 0.4 > sheet.x && y + f.b.h * 0.5 > sheet.y);
        f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})`;
      });
      // Only opacity and transform from here on: anything else has the browser
      // paint again, and this much of the screen takes it several frames.
      shade.style.opacity = Math.max(0.002, seg(heard, 0, 0.12) * (1 - seg(move, 0, 0.35))).toFixed(3);
      // Never quite nothing: that way it's painted while the words are still
      // being said, not in the middle of things when it's due.
      event.style.opacity = Math.max(0.002, come).toFixed(3);
      event.style.transform = `translateY(${((1 - come) * 40).toFixed(1)}px)`;
      booked.style.transform = `scaleY(${Math.max(0.01, seg(move, 0.3, 0.75)).toFixed(3)})`;
    }

    /* The last words are on the back of FCI's last card (film/fci.py), which
       turns over, comes closer and is the page. They're laid out where they'll
       be by then, and carried back to wherever the card is now. */
    function write(name, pos, fade) {
      const card = player?.card;
      let o = fade;
      let m = 'none';
      if (card && name === 'fci') {
        const f = player.frameAt('fci', pos, ease(reel.rest)) - card.from;
        const i = Math.floor(f);
        o = 0;
        if (f >= 0) {
          const a = card.at[Math.min(i, card.at.length - 1)];
          const b = card.at[Math.min(i + 1, card.at.length - 1)];
          const quad = (c) => [0, 2, 4, 6].map((k) => { const [x, y] = player.toScreen('fci', pos, c[k], c[k + 1]); return [x * vw, y * view.clientHeight]; });
          const now = quad(a.map((v, k) => lerp(v, b[k], f - i)));
          const lands = quad(card.at.at(-1));
          // Seen from the front it's wider than it is tall; edge on it's nothing.
          const wide = (q) => ((q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])) / (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) ** 2);
          o = seg(wide(now) / wide(lands), 0.12, 0.45);
          if (f < card.at.length - 1.001) m = onto(lands, now);
        }
      } else if (card && fade > 0) o = 1;
      last.style.opacity = o.toFixed(3);
      last.style.transform = m;
      last.classList.toggle('is-on', o > 0.5);
    }

    function draw(now) {
      const y = reel.y;
      const { name, t } = place(y);
      const fade = seg(y, end, end + FADE * vh);
      if (y > vh * 0.04) player?.more();
      // Words.
      for (const key of ORDER) {
        const [a, b, c, d] = TIMING[key].words;
        const u = key === name ? t : ORDER.indexOf(key) < ORDER.indexOf(name) ? 2 : -2;
        if (calm) show(key, u >= a - 0.12 && u <= d + 0.12 ? 1 : 0, 0);
        else show(key, clamp((u - a) / (b - a)), seg(u, c, d));
      }
      if (message) {
        const u = name === 'qualcomm' ? t : 0;
        speak(calm ? (u > 0.6 && u < 0.95 ? 0.9 : 0) : u);
        message.style.opacity = (1 - seg(u, 0.936, 0.956)).toFixed(3);
      }
      site.dataset.past = name === 'opening' && t < 0.72 ? '0' : '1';
      // The words over the picture take the scene's ink (film.css).
      site.dataset.scene = y > end + FADE * vh * 0.55 ? 'after' : (name === 'qualcomm' && t < 0.1) || (name === 'lingua' && (t > 0.875 || t < 0.03)) || (name === 'opening' && t > 0.88) ? 'close' : name === 'mil' && t > 0.84 ? 'edgeai' : (name === 'fci' && t > 0.71) || (name === 'verg' && t > 0.86) || (name === 'edgeai' && t > 0.88) ? 'plain' : name;
      hint.style.opacity = name === 'opening' ? (1 - seg(t, 0.01, 0.12)).toFixed(3) : '0';
      if (calm || !player) {
        // No film: a picture for each scene, one after another.
        const pic = name === 'opening' && t > 0.6 ? 'lingua' : name;
        const img = view.querySelector('img');
        if (img.dataset.pic !== pic) { img.dataset.pic = pic; img.src = still(shape, pic); }
        img.style.opacity = (1 - fade).toFixed(3);
        write(name, 1, fade);
        return;
      }
      if (fade >= 1 && blank) { if (last.style.transform !== 'none') write(name, 1, fade); return; }
      blank = fade >= 1;
      view.style.visibility = blank ? 'hidden' : 'visible';
      // Pictures. The lamp follows the pointer; left alone, it drifts.
      const lit = name === 'opening' ? 1 - seg(t, 0.03, 0.12) : 0;
      let spot = null;
      if (lit > 0) {
        const idle = now / 1000;
        const [rx, ry] = REST;
        const mine = light.mine * (now - light.seen < 6000 ? 1 : 0);
        const dx = mine ? light.tx : rx + 0.13 * (1 - Math.cos(idle * 0.38));
        const dy = mine ? light.ty : ry + 0.12 * (1 - Math.cos(idle * 0.29));
        const back = seg(t, 0, 0.03);
        light.x += (lerp(dx, rx, back) - light.x) * (back > 0.5 ? 0.3 : mine ? 0.09 : 0.02);
        light.y += (lerp(dy, ry, back) - light.y) * (back > 0.5 ? 0.3 : mine ? 0.09 : 0.02);
        // It comes up as the page does: from low on the right, over the name.
        const up = risen === null ? 0 : clamp((now - risen) / DAWN);
        spot = [lerp(SUNRISE[0], light.x, 1 - (1 - up) ** 3), lerp(SUNRISE[1], light.y, 1 - (1 - up) ** 2)];
        if (up < 1) dirty = true;
      }
      const next = ORDER[ORDER.indexOf(name) + 1] ?? null;
      // It gets to its last frame first, and only then turns into the next.
      const melt = next ? joinOf(shape, name).long : 0;
      const into = melt ? clamp((t - (1 - melt)) / melt) : 0;
      const from = name === 'opening' ? 0.1 : 0;
      const pos = clamp((t - from) / (1 - melt - from));
      write(name, pos, fade);
      if (player.draw({ scene: name, pos, rest: ease(reel.rest), into, next, lit, light: spot ?? REST, fade, hush: name === 'qualcomm' ? HUSH * seg(t, SORTED[0] - 0.05, SORTED[0] + 0.05) * (1 - seg(t, 0.9, 0.94)) : 0 }) && !played) {
        played = true;
        view.classList.add('is-playing');
      }
    }

    /* Watches for frames that arrive late while something's moving, and asks
       less of the machine if there are many. A display that runs at 120 or
       144Hz is held to 60: missing some of those isn't worth a softer picture. */
    function watch(now, moving) {
      const gap = now - pace.last;
      pace.last = now;
      if (gap > 250) { pace.count = 0; pace.late = 0; return; } // came back from another tab
      if (pace.seen.length < 60) {
        pace.seen.push(gap);
        if (pace.seen.length === 60) {
          pace.tick = [...pace.seen].sort((a, b) => a - b)[20];
          pace.gap = Math.max(1000 / 60, pace.tick);
        }
        return;
      }
      if (!moving || !player) return;
      pace.count += 1;
      if (gap > pace.gap * 1.6) pace.late += 1;
      if (pace.count < 100) return;
      const share = pace.late / pace.count;
      pace.count = 0;
      pace.late = 0;
      if (share < 0.14) return;
      pace.level += 1;
      remember(Math.min(pace.level, RATIO.length - 1));
      if (pace.level >= RATIO.length) { plain(); return; }
      player.crisp = false;
      if (pace.level > 2) player.ease();
      measure();
    }

    // Whether the page's fonts are in, so no word changes shape in plain sight.
    const lettered = () => !document.querySelector('link[media="print"]') && document.fonts?.status !== 'loading';

    function frame(now) {
      if (inDesk() || document.hidden) return;
      const goal = position();
      const dt = Math.min(64, now - reel.now);
      reel.now = now;
      // A jump (a link, the end key, another page) goes straight there.
      const leap = reel.y === null || Math.abs(goal - reel.y) > vh * 1.6;
      if (calm || leap || gliding() || Math.abs(goal - reel.y) < 0.2) reel.y = goal;
      else reel.y += (goal - reel.y) * (1 - Math.exp(-dt / 45));
      const y = reel.y;
      const moving = y !== frame.y;
      if (screen && !screen.open) {
        // Nobody can see the picture yet: the time to do whatever is slow.
        if (player?.feed(6)) dirty = true;
        const warm = !player || ![0, 1, 2, 3].some(() => player.prepare());
        const here = player ? player.arrived : { done: 1, first: true, all: view.querySelector('img').complete };
        const shown = !player || played;
        if (screen.tick(now, { done: here.done, first: here.first && shown, all: here.all && shown && warm && lettered() })) { risen = now; dirty = true; }
      } else if (player?.feed(Math.max(1, Math.round(pace.tick / 6)))) dirty = true; // one picture a refresh on a fast display, up to three on a 60Hz one
      else if (!moving) player?.prepare();
      watch(now, moving);
      if (moving) reel.stopped = now;
      const rest = clamp(reel.rest + (moving ? -dt / 140 : now - reel.stopped > 120 ? dt / 320 : 0));
      const settling = rest !== reel.rest;
      reel.rest = rest;
      // Nothing changes under a still page, except the opening's light. Left to
      // itself that drifts, and half the frames are plenty for it.
      const alive = player?.lit && y < starts.opening + TIMING.opening.long * vh * 0.12;
      const lazy = alive && !moving && !dirty && now - light.seen > 1500;
      if (lazy && now - pace.idle < 30) return;
      if (!moving && !dirty && !alive && !settling) return;
      frame.y = y;
      pace.idle = now;
      dirty = false;
      draw(now);
    }

    // What's drawn is gone once it's been shown, so whoever wants to read the
    // canvas (three/snapshot.js) asks for it again first.
    const redraw = () => { if (player && reel.y !== null) { blank = false; draw(performance.now()); } };
    const onPointer = (e) => {
      if (e.pointerType === 'touch' || !player) return;
      const r = view.getBoundingClientRect();
      const [u, v] = player.toPicture('opening', (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      light.tx = clamp(u, 0.02, 0.98);
      light.ty = clamp(v, 0.02, 0.98);
      light.mine = 1;
      light.seen = performance.now();
    };
    // Tabbing to something in a scene that isn't up goes to that scene.
    const onFocus = (e) => {
      if (last.contains(e.target) && !last.classList.contains('is-on')) { jumpTo(end + FADE * vh); return; }
      const name = e.target.closest?.('[data-words]')?.dataset.words;
      if (!name || words[name].el.classList.contains('is-on')) return;
      const [, b, c] = TIMING[name].words;
      jumpTo(starts[name] + TIMING[name].long * vh * clamp((Math.max(b, 0) + c) / 2));
    };
    site.classList.add('film-js');
    begin();
    const size = new ResizeObserver(measure);
    size.observe(stage);
    size.observe(view);
    window.addEventListener('pointermove', onPointer, { passive: true });
    root.addEventListener('focusin', onFocus);
    window.addEventListener('film:draw', redraw);
    // The fonts come when they come (index.html), and change where words are.
    document.fonts?.ready.then(measure);
    document.fonts?.addEventListener('loadingdone', measure);
    const off = onFrame(frame);
    return () => {
      gone = true;
      setStops([]);
      if (screen && !screen.open) screen.drop();
      off();
      size.disconnect();
      document.fonts?.removeEventListener('loadingdone', measure);
      window.removeEventListener('pointermove', onPointer);
      root.removeEventListener('focusin', onFocus);
      window.removeEventListener('film:draw', redraw);
      player?.destroy();
      site.classList.remove('film-js');
      delete site.dataset.past;
      delete site.dataset.scene;
    };
  }, [host]);
}

const LONG = ORDER.reduce((n, k) => n + TIMING[k].long, 0) + FADE;
export default function Film({ intro, go, PageLink }) {
  const host = useRef(null);
  useFilm(host);
  return (
    <div className="film" ref={host} style={{ '--long': LONG }}>
      <div className="film-stage">
        <div className="film-view" data-desk-skip="">
          <img alt="" decoding="async" fetchPriority="high" />
        </div>
        <section className="film-words film-intro" data-words="opening" aria-label="Introduction">{intro}</section>
        {SCENES.map((s) => <Caption key={s.scene} {...s} />)}
        <Message parts={SCENES.find((s) => s.message).message} />
        <div className="film-hint" aria-hidden="true"><i /></div>
        <section className="film-end" aria-label="Get in touch">
          <h2>{CONTACT.title}</h2>
          <p>{CONTACT.blurb} <a href={`mailto:${PROFILE.email}`}>{PROFILE.email}</a></p>
          <p>
            That’s the short version. The details are in <PageLink to="work" go={go}>work</PageLink>, <PageLink to="projects" go={go}>projects</PageLink> and <PageLink to="more" go={go}>more</PageLink>.
          </p>
        </section>
      </div>
    </div>
  );
}

/* After the film, on the card that became the page: any job without a scene of
   its own, by name. With none, it's only the room the last words take up. */
export function Rest() {
  const shown = new Set(SCENES.map((s) => s.id));
  const others = EXPERIENCE.filter((x) => !shown.has(x.id));
  return (
    <section className={others.length ? 'rest has-more' : 'rest'} aria-label={others.length ? `More from ${PROFILE.name}` : undefined}>
      {others.length > 0 && (
        <ul>
          {others.map((x) => (
            <li key={x.id}>
              <h2>{x.orgShort ?? x.org}</h2>
              <p className="rest-line">{x.headline}</p>
              <p className="rest-when">{x.role}<br />{x.period}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
