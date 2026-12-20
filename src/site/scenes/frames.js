/* VERG: noise sharpens into a picture, step by step, the way an image model
   makes one. Then the view pulls back: it was one frame of two hundred. */
import { N } from './thread.js';
import { clamp, lerp, random, seg } from './util.js';

const COUNT = 200;
const SKIES = [
  ['#1d2b4f', '#d9784a', '#f6cf95'], ['#274a6b', '#8fb7c4', '#f3e3c3'], ['#3a2350', '#c25468', '#f7b27a'],
  ['#16323f', '#4e8b8a', '#e6d7a8'], ['#40507a', '#b9a3c2', '#f5d6c0'], ['#0f1c33', '#3f5f8f', '#d6b48c'],
].map((s) => s.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))));
const SUN = [255, 240, 214];

/* The line turns into noise in these colors, two pieces (one block) at a time. */
const NOISE = ['#4a3f52', '#6d6577', '#8c7b91', '#b7a3bd', '#d6cbe0', '#73565f'];
const tone = (i) => Math.floor(Math.abs(Math.sin(Math.floor(i / 2) * 127.1) * 4375.5)) % NOISE.length;

const blank = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/* Dawn over hills: sky, a sun, and ridges that darken toward the viewer.
   `from` and `to` paint only some of the columns, so a big one can be done in pieces.
   With `at`, it paints a w×h picture into a bigger canvas, at that corner. */
function paint(canvas, seed, from = 0, to = canvas.width, at = null) {
  const [w, h] = at ? [at[2], at[3]] : [canvas.width, canvas.height];
  const ctx = canvas.getContext('2d');
  const rand = random(seed * 97 + 3);
  const [top, middle, low] = SKIES[seed % SKIES.length];
  const horizon = 0.5 + rand() * 0.16;
  const sun = [0.2 + rand() * 0.6, horizon - 0.04 - rand() * 0.2, 0.035 + rand() * 0.04];
  const ridges = [0, 1, 2, 3].map((i) => ({ y: horizon + i * 0.11, a: rand() * 9, b: rand() * 9, f: 2 + rand() * 4, s: 0.08 - i * 0.008 }));
  const image = ctx.createImageData(w, h);
  const c = [0, 0, 0];
  for (let px = from; px < to; px++) {
    const x = px / w;
    const edges = ridges.map((r) => r.y - r.s * (Math.sin(x * r.f * 2.2 + r.a) * 0.7 + Math.sin(x * r.f * 5.3 + r.b) * 0.3 + Math.sin(x * 31 + r.b) * 0.06));
    for (let py = 0; py < h; py++) {
      const y = py / h;
      const g = clamp(y / horizon);
      const d = Math.hypot((x - sun[0]) * 1.78, y - sun[1]);
      const glow = clamp(Math.exp(-d * 5.5) * 0.5 + (d < sun[2] ? 1 : 0));
      let ridge = -1;
      edges.forEach((edge, i) => { if (y > edge) ridge = i; });
      for (let k = 0; k < 3; k++) {
        const sky = g < 0.62 ? lerp(top[k], middle[k], g / 0.62) : lerp(middle[k], low[k], (g - 0.62) / 0.38);
        c[k] = ridge < 0 ? lerp(sky, SUN[k], glow) : lerp(middle[k], top[k] * 0.45, 0.3 + ridge * 0.23);
      }
      image.data.set([c[0], c[1], c[2], 255], (py * w + px) * 4);
    }
  }
  ctx.putImageData(image, at ? at[0] : 0, at ? at[1] : 0, from, 0, to - from, h);
  return canvas;
}

function grainy(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  const rand = random(seed);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = rand() * 190 + 20;
    image.data.set([v + rand() * 50, v + rand() * 40 - 12, v + rand() * 60, 255], i);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export default function frames() {
  // The same picture and noise at rising resolutions: each step resolves finer detail.
  // Painting them all at once would freeze the page for a moment, so it's done in pieces.
  const jobs = [];
  const later = (w, h, make) => { const c = blank(w, h); jobs.push(() => make(c)); return c; };
  const steps = [16, 32, 64, 128, 256, 512].map((w, i) => {
    const clean = blank(w, (w * 9) / 16);
    for (let x = 0; x < w; x += 64) jobs.push(() => paint(clean, 0, x, Math.min(w, x + 64)));
    return { clean, noise: i < 5 ? later(w, (w * 9) / 16, (c) => grainy(c, 60 + i)) : null };
  });
  // The two hundred small ones share one sheet: one picture for the graphics card to hold, not two hundred.
  const sheet = blank(64 * 20, 36 * 10);
  const cell = (i) => [(i % 20) * 64, Math.floor(i / 20) * 36, 64, 36];
  for (let i = 0; i < COUNT; i += 3) jobs.push(() => { for (let j = i; j < Math.min(COUNT, i + 3); j++) paint(sheet, j + 1, 0, 64, cell(j)); });
  const grain = Array.from({ length: 8 }, (_, i) => later(32, 18, (c) => grainy(c, 300 + i)));
  const grid = (narrow) => (narrow ? { cols: 10, rows: 20, c: 4, r: 9 } : { cols: 20, rows: 10, c: 9, r: 4 });
  const settle = (t, c, r, home) => {
    const far = Math.hypot((c - home.c) / 11, (r - home.r) / 11);
    return seg(t, 0.5 + far * 0.26, 0.64 + far * 0.3);
  };
  return {
    work() {
      jobs.shift()?.();
      return jobs.length > 0;
    },
    count(t, narrow) {
      const home = grid(narrow);
      let done = 0;
      for (let i = 0; i < COUNT; i++) done += settle(t, i % home.cols, Math.floor(i / home.cols), home) > 0.95 ? 1 : 0;
      return Math.max(done, t > 0.42 ? 1 : 0) / COUNT; // the first one is finished before the rest appear
    },
    draw(ctx, { w, h, area, narrow, accent, ground }, t) {
      while (jobs.length) jobs.shift()();
      const home = grid(narrow);
      const pull = seg(t, 0.44, 0.84);
      const gap = narrow ? 3 : 5;
      const near = Math.max(w, (h * 16) / 9) * 1.02;
      const far = Math.min((narrow ? area.w : w * 0.95) / home.cols, ((area.h / home.rows) * 16) / 9);
      const tw = far * (near / far) ** (1 - pull);
      const th = (tw * 9) / 16;
      const k = (tw - far) / (near - far);
      const farHeight = (far * 9) / 16;
      const mx = lerp(area.x + area.w / 2 + (home.c + 0.5 - home.cols / 2) * far, w / 2, k);
      const my = lerp(area.y + area.h / 2 + (home.r + 0.5 - home.rows / 2) * farHeight, h / 2, k);

      for (let i = 0; i < COUNT; i++) {
        const c = i % home.cols;
        const r = Math.floor(i / home.cols);
        const x = mx + (c - home.c - 0.5) * tw + gap / 2;
        const y = my + (r - home.r - 0.5) * th + gap / 2;
        const dw = tw - gap;
        const dh = th - gap;
        if (x > w || y > h || x + dw < 0 || y + dh < 0) continue;
        if (c === home.c && r === home.r) {
          const p = clamp((t - 0.03) / 0.4);
          const at = p * (steps.length - 0.4);
          const level = Math.min(steps.length - 1, Math.floor(at));
          ctx.imageSmoothingEnabled = level >= 4;
          ctx.imageSmoothingQuality = 'high';
          ctx.globalAlpha = 1;
          ctx.drawImage(steps[level].clean, x, y, dw, dh);
          if (level < steps.length - 1) {
            ctx.globalAlpha = at - level;
            ctx.drawImage(steps[level + 1].clean, x, y, dw, dh);
          }
          const rough = (1 - seg(p, 0.02, 0.96)) ** 1.3;
          if (rough > 0.004) {
            ctx.imageSmoothingEnabled = false;
            ctx.globalAlpha = rough;
            ctx.drawImage(steps[Math.min(4, level + 1)].noise, x, y, dw, dh);
          }
          continue;
        }
        const p = settle(t, c, r, home);
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = 1;
        const [sx, sy] = cell(i);
        ctx.drawImage(sheet, sx + 0.5, sy + 0.5, 63, 35, x, y, dw, dh);
        if (p < 1) {
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = 1 - p;
          ctx.drawImage(grain[(i * 5 + Math.floor(t * 90)) % 8], x, y, dw, dh);
        }
      }
      ctx.globalAlpha = 1;
      // While the picture fills the screen, the caption gets its own dark ground.
      const from = area.y + area.h * lerp(1, 0.6, Math.min(1, k * 6));
      const fade = ctx.createLinearGradient(0, from, 0, area.y + area.h + 36);
      fade.addColorStop(0, `${ground}00`);
      fade.addColorStop(1, ground);
      ctx.fillStyle = fade;
      ctx.fillRect(0, from, w, h - from);

      // The line leaves as a strip through every picture, row by row.
      if (t) {
        const x0 = mx - (home.c + 0.5) * tw;
        const points = Array.from({ length: home.rows }, (_, r) => {
          const y = my + (r - home.r) * th;
          const row = [[x0, y], [x0 + home.cols * tw, y]];
          return r % 2 ? row.reverse() : row;
        }).flat();
        return { points, width: 2.5, color: accent };
      }
      // It arrives as the noise: two pieces to a block, as thick as the block is tall.
      const cols = 32;
      const bw = (tw - gap) / cols;
      const bh = (th - gap) / 18;
      const segs = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        const x = mx - tw / 2 + gap / 2 + ((i % (cols * 2)) * bw) / 2;
        const y = my - th / 2 + gap / 2 + (Math.floor(i / (cols * 2)) + 0.5) * bh;
        segs.set([x, y, x + bw / 2, y], i * 4);
      }
      return { segs, width: bh * 1.04, color: NOISE[2], cap: 'butt', tones: NOISE, tone };
    },
  };
}
