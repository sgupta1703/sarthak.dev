/* The one line that runs through the home page. It opens as a single stroke of
   small shapes, one per scene; scrolling dives into it, and between scenes it
   turns from the last thing one scene drew into the first thing the next one
   will. At the end it's the same stroke again, with names.

   However it's drawn, the line is always N pieces, so any shape can turn into
   any other: a piece is x0, y0, x1, y1 in a flat array. */
import { clamp, lerp, smooth } from './util.js';

export const N = 1152;

/* Cut a path into N pieces. Every edge gets at least one, so corners stay
   sharp; the rest are shared out by length. `starts[i]` is point i's piece. */
export function divide(points) {
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    lengths.push(d);
    total += d;
  }
  const spare = N - lengths.length;
  const segs = new Float32Array(N * 4);
  const starts = [0];
  let k = 0;
  let run = 0;
  let given = 0;
  lengths.forEach((d, e) => {
    run += d;
    const upTo = Math.round((spare * run) / (total || 1));
    const n = 1 + upTo - given;
    given = upTo;
    const [ax, ay] = points[e];
    const [bx, by] = points[e + 1];
    for (let j = 0; j < n; j++, k++) {
      segs[k * 4] = lerp(ax, bx, j / n);
      segs[k * 4 + 1] = lerp(ay, by, j / n);
      segs[k * 4 + 2] = lerp(ax, bx, (j + 1) / n);
      segs[k * 4 + 3] = lerp(ay, by, (j + 1) / n);
    }
    starts.push(k);
  });
  return { segs, starts };
}

/* `only(i)` picks which pieces to draw. */
export function stroke(ctx, segs, from = 0, to = N, only = null) {
  ctx.beginPath();
  let x = NaN;
  let y = NaN;
  for (let i = from * 4; i < to * 4; i += 4) {
    if (only && !only(i / 4)) continue;
    if (Math.abs(segs[i] - x) > 0.02 || Math.abs(segs[i + 1] - y) > 0.02 || x !== x) ctx.moveTo(segs[i], segs[i + 1]);
    x = segs[i + 2];
    y = segs[i + 3];
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/* Round the corners of a path: r is in the path's own units. */
export function rounded(points, r) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const toward = ([qx, qy]) => {
      const d = Math.hypot(qx - px, qy - py) || 1;
      const k = Math.min(0.5, r / d);
      return [lerp(px, qx, k), lerp(py, qy, k)];
    };
    const a = toward(points[i - 1]);
    const b = toward(points[i + 1]);
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      out.push([lerp(lerp(a[0], px, t), lerp(px, b[0], t), t), lerp(lerp(a[1], py, t), lerp(py, b[1], t), t)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}
export const box = (x, y, w, h, r) => rounded([[x + w / 2, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y], [x + w / 2, y]], r);

/* Pieces on their way from one shape to another, as a wave from the line's
   start to its end, with a little slack in it while it moves. */
const eased = new Float32Array(N + 1);
export function blend(out, a, b, p, slack) {
  const lag = 0.4;
  for (let i = 0; i <= N; i++) eased[i] = smooth(clamp(p * (1 + lag) - (lag * i) / N));
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    for (let end = 0; end < 2; end++) {
      const v = eased[i + end];
      const sag = Math.sin(v * Math.PI) * slack * Math.sin((i + end) * 0.014 + p * 8);
      out[o + end * 2] = lerp(a[o + end * 2], b[o + end * 2], v);
      out[o + end * 2 + 1] = lerp(a[o + end * 2 + 1], b[o + end * 2 + 1], v) + sag;
    }
  }
  return out;
}

/* ─── The small shapes ──────────────────────────────────────────────────── */
/* Each runs from (0, 0) to (1, 0), about one unit up and down, and moves a
   little with time. A scene without one is a plain stretch of line. ROUND is
   how much to round a shape's corners, in units. */
const ROUND = { directory: 0.16, frames: 0.07 };
const hump = (x, at, width) => Math.exp(-(((x - at) / width) ** 2));
const path = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const SHAPES = {
  // Handwriting.
  sentence: (time) => path(96, (u) => {
    const a = u * Math.PI * 6;
    const tall = [0.95, 1.6, 0.75][Math.min(2, Math.floor(u * 3))];
    const y = (tall * (1 - Math.cos(a))) / 2 - 0.3 * Math.sin(u * Math.PI);
    return [(a + 2.1 * Math.sin(a)) / (Math.PI * 6) + (y * (0.05 + 0.015 * Math.sin(time * 1.1))), y].map((v) => (u === 0 || u === 1 ? Math.round(v) : v));
  }),
  // A voice.
  voice: (time) => [[0, 0], ...Array.from({ length: 17 }, (_, i) => {
    const x = (i + 1) / 18;
    const y = (0.2 + 0.8 * Math.abs(Math.sin(i * 1.9 + 0.6))) * Math.sin(x * Math.PI) ** 0.6 * (0.78 + 0.22 * Math.sin(time * 4 + i * 0.9));
    return [[x, 0], [x, y], [x, -y], [x, 0]];
  }).flat(), [1, 0]],
  // Rows of a list.
  directory: () => [[0, 0], [0, 0.85], [0.87, 0.85], [0.87, 0.42], [0.13, 0.42], [0.13, 0], [0.87, 0], [0.87, -0.42], [0.13, -0.42], [0.13, -0.85], [1, -0.85], [1, 0]],
  // Hills on the sea floor.
  sonar: (time) => path(60, (x) => {
    const swell = (k) => 1 + 0.12 * Math.sin(time * 0.9 + k);
    return [x, Math.sin(x * Math.PI) ** 0.4 * (0.55 * hump(x, 0.2, 0.1) * swell(0) + 1.05 * hump(x, 0.47, 0.12) * swell(2) + 0.7 * hump(x, 0.77, 0.1) * swell(4)) - 0.25 * Math.sin(x * Math.PI * 3) * Math.sin(x * Math.PI)];
  }),
  // A radio wave.
  signal: (time) => path(120, (x) => [x, Math.sin(x * Math.PI * 12 - time * 2.4) * Math.sin(x * Math.PI) ** 1.4]),
  // A picture.
  frames: () => [[0, 0], [0, 0.85], [1, 0.85], [1, -0.85], [0, -0.85], [0, -0.35], [0.3, 0.3], [0.48, -0.12], [0.7, 0.45], [1, 0]],
};

/* The whole line: one row across a wide screen, rows of two down a tall one.
   It has the band from `top` to `bottom` to itself. Opening, it ends in an
   arrow pointing down the page; `ending`, it comes to a full stop. */
export function overview({ w, h, top, bottom, narrow, names, time, ending }) {
  const per = narrow ? 2 : names.length;
  const rows = Math.ceil(names.length / per);
  const width = Math.min(w * (narrow ? 0.9 : 0.89), 1240);
  const x0 = (w - width) / 2;
  const cell = width / per;
  // With no room under the words (a phone on its side) it waits below the screen.
  const fits = bottom - top > 110 * (narrow ? 1.6 : 1);
  const band = fits ? bottom - top : 320;
  const y0 = fits ? top + (narrow ? 14 : 0) : h + 60;
  const lead = ending || !narrow ? 0 : 56; // room for the arrow under the last row
  const rowHeight = (band - lead) / (rows + (narrow ? 0.25 : 0));
  const unit = Math.min(cell * 0.25, rowHeight * 0.27, 58);
  const wide = Math.min(cell * 0.62, unit * 2.9);
  const points = [];
  const marks = [];
  const add = (...more) => points.push(...more);
  names.forEach((name, i) => {
    const row = Math.floor(i / per);
    const dir = row % 2 ? -1 : 1;
    const y = y0 + rowHeight * (row + 0.5);
    if (!i) add([-20, y]);
    const x = dir > 0 ? x0 + cell * ((i % per) + 0.5) : x0 + width - cell * ((i % per) + 0.5);
    const from = points.length;
    const shape = (SHAPES[name] ?? (() => [[0, 0], [1, 0]]))(time).map(([px, py]) => [x + dir * (px - 0.5) * wide, y - py * unit]);
    add(...(ROUND[name] ? rounded(shape, ROUND[name] * unit) : shape));
    marks.push({ name, x, y, from, to: points.length - 1 });
    const last = i === names.length - 1;
    if (!last && (i + 1) % per) return;
    const end = x + dir * wide * 0.5;
    if (last && ending) { add([end + dir * cell * 0.17, y]); return; }
    const edge = dir > 0 ? Math.min(w - 13, x0 + width + 26) : Math.max(13, x0 - 26);
    if (!last) {
      add(...rounded([[end, y], [edge, y], [edge, y + rowHeight], [edge - dir * 40, y + rowHeight]], 24).slice(1));
      return;
    }
    // Opening, it turns down and ends in an arrow near the bottom of the screen,
    // bobbing a little: there's more below.
    const tip = fits ? Math.max(y + 48, Math.min(h, bottom) - 30) + Math.sin(time * 2.6) * 7 : h + 120;
    const barb = clamp(unit * 0.5, 12, 18);
    add(...rounded([[end, y], [edge, y], [edge, tip]], 24).slice(1), [edge - barb, tip - barb], [edge, tip], [edge + barb, tip - barb]);
  });
  const { segs, starts } = divide(points);
  for (const m of marks) { m.from = starts[m.from]; m.to = starts[m.to]; }
  return { segs, marks, unit, cell, stop: points[points.length - 1] };
}

/* Move in on one of the shapes: `z` runs from 0, the whole line, to 1. */
export function approach(line, mark, z, w, h) {
  const most = 3.6;
  const scale = most ** z;
  const k = (scale - 1) / (most - 1);
  const x = lerp(mark.x, w / 2, k);
  const y = lerp(mark.y, h * 0.46, k);
  const move = (px, py) => [x + (px - mark.x) * scale, y + (py - mark.y) * scale];
  for (let i = 0; i < line.segs.length; i += 2) [line.segs[i], line.segs[i + 1]] = move(line.segs[i], line.segs[i + 1]);
  line.stop = move(...line.stop);
  for (const m of line.marks) if (m !== mark) [m.x, m.y] = move(m.x, m.y);
  [mark.x, mark.y] = [x, y];
  line.unit *= scale;
  return line;
}
