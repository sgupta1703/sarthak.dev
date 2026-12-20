import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { EXPERIENCE, SCENES } from '../../content/portfolio.js';
import { approach, blend, divide, N, overview, stroke } from './thread.js';
import { clamp, lerp, seg, serif } from './util.js';
import directory from './directory.js';
import frames from './frames.js';
import sentence from './sentence.js';
import signal from './signal.js';
import sonar from './sonar.js';
import voice from './voice.js';
import './scenes.css';

/* The home page, told with one line (thread.js). It draws itself under the
   opening words; scrolling follows it through a full-screen scene per job, each
   showing how that work works, and back out to the whole line.

   The scenes don't know about each other. A scene is a module with
   `draw(ctx, view, t)`, where t runs 0 to 1 while its section is held on
   screen, and an entry in SCENES (content/portfolio.js). At t = 0 and t = 1,
   draw returns the line it starts from and ends on, and the stretch between two
   sections turns one into the other. Reorder, drop or add scenes freely.

   Everything is painted on one canvas behind the page (<Thread/>). The words
   stay put in one sticky layer and fade from scene to scene; the sections in
   the page's flow are only lengths of scrolling. */

const MAKE = { sentence, voice, directory, sonar, signal, frames };
/* Each scene has its own ground and ink. `accent` marks what the scene is
   about; `line` is its color in the finished line, on the page's own ground.
   `live` is the part of t where something moves, so no scrolling is wasted on
   the rest. */
const LOOK = {
  sentence: { ground: '#f4e7d1', ink: '#1d1712', accent: '#c23b16', line: '#c23b16', live: [0, 0.98] },
  voice: { ground: '#111113', ink: '#f3eee5', accent: '#ff8a5b', line: '#e2622f', live: [0.02, 0.87] },
  directory: { ground: '#fcfaf6', ink: '#1a1a18', accent: '#1c7a58', line: '#1c7a58', live: [0.02, 0.97] },
  sonar: { ground: '#0c2a33', ink: '#d8ece6', accent: '#ffc65c', line: '#0f6f86', live: [0, 0.97] },
  signal: { ground: '#e6eaf4', ink: '#141c38', accent: '#2c47d6', warn: '#e2451f', line: '#2c47d6', live: [0.07, 0.93] },
  frames: { ground: '#141217', ink: '#f2ede6', accent: '#f6b27a', line: '#b0446a', live: [0.03, 0.94] },
};
/* How a section's scrolling is spent: the last CROSS screens of it turn into
   the next scene, and the scene rests, finished, for the last bit before that. */
const CROSS = 0.85;
const REST = 0.08;
function moment(name, k) {
  if (k <= 0 || k >= 1 - REST) return k > 0 ? 1 : 0;
  return lerp(...LOOK[name].live, k / (1 - REST));
}
const NAMES = SCENES.map((s) => s.scene);
const external = { target: '_blank', rel: 'noopener' };
const stillMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const inDesk = () => document.documentElement.classList.contains('is-3d');
const jobOf = (id) => EXPERIENCE.find((e) => e.id === id);
const shortName = (job) => job.orgShort ?? job.org;
/* Where an element starts on the page, wherever it's scrolled or animated to. */
const pageTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };

export function Thread() {
  return <div className="thread" aria-hidden="true"><div className="thread-hold"><canvas className="thread-canvas" /></div></div>;
}

function Caption({ scene, id, stat, shows }) {
  const job = jobOf(id);
  const look = LOOK[scene];
  const figure = stat === undefined ? null : job.stats[stat];
  const value = figure && (figure.text ?? `${figure.value.toLocaleString('en-US')}${figure.suffix ?? ''}`);
  return (
    <section className="scene-caption" data-caption={scene} aria-label={job.org} style={{ '--ink': look.ink, '--mark': look.accent }}>
      <div>
        <h2>{job.url ? <a href={job.url} {...external}>{job.org}</a> : shortName(job)}</h2>
        <p>{job.role}, <em>{job.period}</em></p>
      </div>
      <p className="scene-line">{job.headline}</p>
      {figure && (
        <p className="scene-figure">
          <span className="sr-only">{value} {figure.label}</span>
          <span aria-hidden="true" className="scene-number" data-count={figure.value} data-suffix={figure.suffix ?? ''}>{value}</span>
          <span aria-hidden="true">{figure.label}</span>
        </p>
      )}
      <p className="sr-only">{shows}</p>
    </section>
  );
}

function useStory(host, ending) {
  useEffect(() => {
    const site = host.current.closest('.site');
    const canvas = site.querySelector('.thread-canvas');
    if (!canvas) return undefined; // the copy of home that fades out as you leave it
    const still = stillMotion();
    // Wheel scrolling glides to a stop. Touch, keys and the scrollbar stay
    // native, and the 3D desk keeps its own wheel.
    const lenis = still ? null : new Lenis({ autoRaf: false, lerp: 0.1, virtualScroll: () => !inDesk() });
    const page = getComputedStyle(site).getPropertyValue('--bg').trim() || '#fcfaf6';
    const captions = host.current.querySelector('.captions');
    const scenes = [...host.current.querySelectorAll('.scene')].map((el) => {
      const caption = captions.querySelector(`[data-caption="${el.dataset.scene}"]`);
      return { el, name: el.dataset.scene, caption, number: caption.querySelector('[data-count]'), art: null };
    });
    const ctx = canvas.getContext('2d');
    const mixed = new Float32Array(N * 4);
    const shots = { start: { key: '' }, end: { key: '' } };
    const view = { w: 0, h: 0, narrow: false, ratio: 1 };
    let gone = false;
    let raf = 0;
    let y = window.scrollY;
    let fonts = false;
    let vh = 1;
    let layout = 0;
    let words = { home: 0, end: 0, foot: 0 }; // where the text ends, on the opening and closing screens
    let finish = 0;
    let born = 0;
    let drawn = '';

    function measure() {
      if (gone) return;
      vh = captions.offsetHeight;
      view.w = canvas.parentElement.clientWidth;
      view.h = canvas.parentElement.clientHeight;
      view.narrow = view.w < 700 || view.w / vh < 0.95;
      view.ratio = Math.min(window.devicePixelRatio || 1, 2);
      for (const s of scenes) {
        s.top = pageTop(s.el);
        s.play = s.el.offsetHeight - vh * CROSS;
        s.captionTop = s.caption.offsetTop;
      }
      const bottom = (el) => pageTop(el) + el.offsetHeight;
      const foot = site.querySelector('.foot');
      const tail = scenes[scenes.length - 1];
      finish = Math.max(tail.top + tail.play + 1, document.documentElement.scrollHeight - window.innerHeight); // the bottom of the page
      words = { home: bottom(site.querySelector('.home').lastElementChild), end: Math.max(0, bottom(ending.current.firstElementChild) - finish), foot: (foot ? pageTop(foot) : finish + vh) - finish };
      layout += 1;
      drawn = '';
    }

    /* ─── Scenes ────────────────────────────────────────────────────────── */
    function paint(target, s, t) {
      const { w, h, narrow, ratio } = view;
      const side = narrow ? Math.max(16, w * 0.055) : Math.max(w * 0.055, (w - 1240) / 2);
      const top = vh * (narrow ? 0.06 : 0.09);
      const area = { x: side, y: top, w: w - side * 2, h: s.captionTop - top - (narrow ? 20 : 34) };
      target.setTransform(ratio, 0, 0, ratio, 0, 0);
      target.globalAlpha = 1;
      target.fillStyle = LOOK[s.name].ground;
      target.fillRect(0, 0, w, h);
      s.art ??= MAKE[s.name]();
      return s.art.draw(target, { w, h, area, narrow, ...LOOK[s.name] }, t);
    }
    /* A scene's first or last moment, kept as a picture, with its line. */
    const keyOf = (s) => `${s.name} ${layout} ${canvas.width}x${canvas.height}`;
    function shot(which, s) {
      const c = shots[which];
      if (c.key === keyOf(s)) return c;
      c.canvas ??= document.createElement('canvas');
      // Resizing a canvas, even to the size it already is, throws its memory away.
      if (c.canvas.width !== canvas.width) c.canvas.width = canvas.width;
      if (c.canvas.height !== canvas.height) c.canvas.height = canvas.height;
      const line = paint(c.canvas.getContext('2d'), s, which === 'end' ? 1 : 0);
      c.line = { cap: 'round', alpha: 1, ...line, segs: line.segs ?? divide(line.points).segs };
      c.key = keyOf(s);
      return c;
    }
    function count(s, t) {
      if (!s.number?.dataset.count || !s.art?.count) return;
      s.number.textContent = `${Math.round(Number(s.number.dataset.count) * s.art.count(t, view.narrow)).toLocaleString('en-US')}${s.number.dataset.suffix}`;
    }

    /* ─── Between scenes ────────────────────────────────────────────────── */
    function whole(u, time, closing) {
      const { w, h, narrow } = view;
      const line = overview({
        w, h, narrow, names: NAMES, time, ending: closing,
        top: closing ? words.end : words.home,
        bottom: closing ? words.foot : vh,
      });
      const z = closing ? 1 - seg(u, 0.42, 0.96) : seg(u, 0, 0.6);
      if (z > 0) approach(line, line.marks[closing ? line.marks.length - 1 : 0], z, w, h);
      return { ...line, width: lerp(1.6, 3, z), color: '#000000', cap: 'round', alpha: 1 };
    }

    function cross(from, to, u, now) {
      const { w, h, narrow, ratio } = view;
      const time = still ? 0 : now / 1000;
      const a = from ? shot('end', from) : { line: whole(u, time, false) };
      const b = to ? shot('start', to) : { line: whole(u, time, true) };
      const p = clamp((u - 0.1) / 0.74);
      const segs = blend(mixed, a.line.segs, b.line.segs, p, h * 0.025);
      let middle = 0;
      for (let i = 1; i < segs.length; i += 64) middle += segs[i] / (segs.length / 64);
      middle = clamp(middle, h * 0.1, h * 0.9);
      const width = a.line.width * (b.line.width / a.line.width) ** seg(p, 0, 1);
      const strength = (from ? seg(u, 0, 0.06) : 1) * (to ? 1 - seg(u, 0.93, 1) : 1) * lerp(a.line.alpha, b.line.alpha, seg(p, 0.5, 1));
      // Opening, the line is still being drawn when the page has just loaded.
      const reach = from || still ? 1 : clamp(Math.max(seg(now - born, 250, 3000), u * 4));
      const line = (color) => {
        ctx.globalAlpha = strength;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.lineCap = p > 0.5 ? b.line.cap : a.line.cap;
        const { tones, tone } = b.line;
        if (tones && color === b.line.color) tones.forEach((c, n) => { ctx.strokeStyle = c; stroke(ctx, segs, 0, N, (i) => tone(i) === n); });
        else stroke(ctx, segs, 0, Math.ceil(N * reach));
        ctx.globalAlpha = 1;
      };
      const picture = (s, alpha) => {
        if (!s.canvas || alpha <= 0) return;
        ctx.globalAlpha = alpha;
        ctx.drawImage(s.canvas, 0, 0, w, h);
        ctx.globalAlpha = 1;
      };
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const open = seg(u, 0.26, 0.7);
      if (open < 1) {
        ctx.fillStyle = from ? LOOK[from.name].ground : page;
        ctx.fillRect(0, 0, w, h);
        picture(a, 1 - seg(u, 0.02, 0.26));
        line(a.line.color);
      }
      // The next scene's ground opens outward from the line, which changes color inside it.
      if (open > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, middle * (1 - open), w, middle * open + (h - middle) * open);
        ctx.clip();
        ctx.fillStyle = to ? LOOK[to.name].ground : page;
        ctx.fillRect(0, 0, w, h);
        picture(b, seg(u, 0.78, 0.97));
        line(b.line.color);
        ctx.restore();
      }
      if (!from && reach < 1) {
        const tip = (Math.ceil(N * reach) - 1) * 4;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(segs[tip + 2], segs[tip + 3], 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (to) return;
      // The end: every shape gets its scene's color and its name.
      const known = seg(u, 0.84, 1);
      if (!known) return;
      const names = SCENES.map((s) => shortName(jobOf(s.id)));
      let size = narrow ? 13.5 : clamp(w / 88, 14, 17);
      ctx.font = serif(size);
      size *= Math.min(1, (b.line.cell * 0.92) / Math.max(...names.map((n) => ctx.measureText(n).width)));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = width * 1.35;
      b.line.marks.forEach((m, i) => {
        const show = seg(known, i * 0.11, 0.45 + i * 0.11);
        ctx.globalAlpha = show;
        ctx.strokeStyle = LOOK[m.name].line;
        stroke(ctx, segs, m.from, m.to);
        ctx.fillStyle = LOOK[m.name].line;
        ctx.font = serif(size);
        ctx.fillText(names[i], m.x, m.y + b.line.unit * 1.25 + size * 1.5 + (1 - show) * 8);
      });
      ctx.globalAlpha = known;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(...b.line.stop, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    /* ─── The scroll position ───────────────────────────────────────────── */
    function place() {
      if (y < scenes[0].top) return { from: null, to: scenes[0], u: clamp(y / scenes[0].top) };
      const i = scenes.findLastIndex((s) => y >= s.top);
      const s = scenes[i];
      const over = y - s.top - s.play;
      if (over <= 0) return { at: s, t: moment(s.name, (y - s.top) / s.play) };
      const next = scenes[i + 1] ?? null;
      return { from: s, to: next, u: clamp(over / ((next ? next.top : finish) - s.top - s.play)) };
    }

    function draw(now) {
      if (!fonts || gone || !view.w) return;
      born ||= now;
      const W = Math.round(view.w * view.ratio);
      const H = Math.round(view.h * view.ratio);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; drawn = ''; }
      const { at, t, from, to, u } = place();
      const alive = !still && !at && (!from || !to); // the whole line never quite stops moving
      const key = at ? `${at.name} ${t}` : `${from?.name} ${to?.name} ${u}`;
      if (key === drawn && !alive) return;
      drawn = key;
      for (const s of scenes) {
        const o = s === at ? 1 : s === from ? 1 - seg(u, 0, 0.18) : s === to ? seg(u, 0.82, 1) : 0;
        s.caption.style.opacity = o.toFixed(3);
        s.caption.style.transform = o < 1 ? `translateY(${((1 - o) * 10).toFixed(1)}px)` : 'none';
        s.caption.classList.toggle('is-on', o > 0.5);
      }
      ending.current.style.opacity = at || to ? 0 : seg(u, 0.66, 0.9).toFixed(3);
      if (at) {
        paint(ctx, at, still ? 1 : t);
        count(at, still ? 1 : t);
      } else if (still) {
        // No movement: the finished pictures, one after the other.
        if (u < 0.5 && from) { paint(ctx, from, 1); count(from, 1); }
        else if (u >= 0.5 && to) { paint(ctx, to, 1); count(to, 1); }
        else cross(null, null, from ? 1 : 0, now); // the whole line, opening or closing
      } else {
        cross(from, to, u, now);
        if (from) count(from, 1);
        if (to) count(to, 0);
      }
    }

    /* Scroll, then draw, in the same frame: the picture is never behind the page. */
    function frame(now) {
      raf = requestAnimationFrame(frame);
      lenis?.raf(now);
      if (inDesk()) return;
      y = window.scrollY;
      draw(now);
    }

    /* Building a scene, and the pictures the next stretch needs, takes a moment,
       so it's done in idle time rather than mid-scroll. Scrolling steadily leaves
       no idle time, so after a short wait it's done anyway, between frames: one
       picture costs far less there than in the middle of the stretch that needs it. */
    const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 150 }) : (f) => setTimeout(f, 60);
    function ready() {
      if (gone || !fonts || inDesk() || !canvas.width) return;
      // `work` does one small piece of a scene's preparation and says whether there's more.
      const raw = scenes.find((s) => !s.art || s.art.work?.());
      if (raw) { raw.art ??= MAKE[raw.name](); idle(ready); return; }
      const { at, t, to } = place();
      if (still || (!at && !to)) return;
      const i = scenes.indexOf(at ?? to);
      const wanted = !at || t < 0.25 ? [['start', scenes[i]], ['end', scenes[i - 1]]] : [['end', scenes[i]], ['start', scenes[i + 1]]];
      const next = wanted.find(([which, s]) => s && shots[which].key !== keyOf(s));
      if (next && at) { shot(...next); idle(ready); } else if (next && shots.start.key !== keyOf(to)) shot('start', to);
    }

    const size = new ResizeObserver(measure);
    size.observe(host.current);
    size.observe(canvas.parentElement);
    // Tabbing to a link in a scene that isn't showing goes to that scene.
    const onFocus = (e) => {
      const s = scenes.find((x) => x.caption.contains(e.target));
      if (s && !s.caption.classList.contains('is-on')) window.scrollTo({ top: s.top + s.play * 0.9, behavior: 'instant' });
    };
    captions.addEventListener('focusin', onFocus);
    raf = requestAnimationFrame(frame);
    Promise.all([document.fonts.load('16px "Libre Caslon Text"'), document.fonts.load('italic 16px "Libre Caslon Text"')])
      .catch(() => {}).then(() => { fonts = true; measure(); idle(ready); });
    const warm = setInterval(() => idle(ready), 400);
    return () => {
      gone = true;
      clearInterval(warm);
      cancelAnimationFrame(raf);
      size.disconnect();
      captions.removeEventListener('focusin', onFocus);
      lenis?.destroy();
    };
  }, [host, ending]);
}

export default function Scenes({ go, PageLink }) {
  const host = useRef(null);
  const ending = useRef(null);
  useStory(host, ending);
  return (
    <>
      <div className="scenes" ref={host}>
        <div className="captions">{SCENES.map((s) => <Caption key={s.scene} {...s} />)}</div>
        {SCENES.map((s) => <div className="scene" data-scene={s.scene} key={s.scene} />)}
      </div>
      <div className="scenes-end" ref={ending}>
        <p>
          That’s the short version. The details are in <PageLink to="work" go={go}>work</PageLink>, <PageLink to="projects" go={go}>projects</PageLink> and <PageLink to="more" go={go}>more</PageLink>.
        </p>
      </div>
    </>
  );
}
