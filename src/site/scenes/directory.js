/* FCI: five thousand scraps, one mark each, find their place in a directory.
   Then the page leans in until the marks turn out to be listings. */
import { N } from './thread.js';
import { clamp, lerp, random, seg, serif } from './util.js';

const COUNT = 5000;
const SAMPLES = [
  ['Food pantry', 'Anyone', 'Tue and Thu, 9 to 12', 'Free'],
  ['Legal aid clinic', 'Tenants', 'By appointment', 'Free'],
  ['Walk-in clinic', 'Adults without insurance', 'Weekdays', 'Sliding scale'],
  ['Tax help', 'Lower incomes', 'February to April', 'Free'],
  ['Job training', 'Adults', 'Evenings', 'Free'],
  ['Rides for seniors', '60 and over', 'Weekdays', 'Free'],
  ['After-school tutoring', 'Kindergarten to 8th', 'Weekdays, 3 to 6', 'Free'],
  ['Rent assistance', 'Families', 'By phone', 'Free'],
  ['Diaper bank', 'Parents', 'First Saturday', 'Free'],
];

export default function directory() {
  const rand = random(44);
  const marks = Array.from({ length: COUNT }, () => ({
    x: rand() * 1.16 - 0.08, y: rand() * 1.2 - 0.1, turn: (rand() - 0.5) * Math.PI * 1.6, size: 0.6 + rand() ** 3 * 3.2,
    length: 0.42 + rand() * 0.5, wait: rand(), sway: rand() * 6.28,
  }));
  return {
    count: (t) => clamp((t - 0.08) / 0.47),
    draw(ctx, { w, h, area, narrow, ink, accent, ground }, t) {
      const aspect = 2.7;
      const cols = Math.max(8, Math.round(Math.sqrt((COUNT * area.w) / area.h / aspect)));
      const rows = Math.ceil(COUNT / cols);
      const cw = area.w / cols;
      const ch = area.h / rows;
      const zoom = seg(t, 0.6, 0.97);
      const target = Math.min(area.w * (narrow ? 0.86 : 0.36), 480);
      const scale = (target / cw) ** zoom;
      // Lean in on one listing: the point that stays put slides to the middle.
      const focus = { c: Math.floor(cols * 0.5), r: Math.floor(rows * 0.5) };
      const fx = area.x + (focus.c + 0.5) * cw;
      const fy = area.y + (focus.r + 0.5) * ch;
      const k = (scale - 1) / (target / cw - 1);
      const mx = lerp(fx, area.x + area.w * 0.5, k);
      const my = lerp(fy, area.y + area.h * 0.5, k);
      const read = seg(zoom, 0.72, 0.95);
      ctx.fillStyle = ink;
      const thick = Math.max(1.1, ch * 0.34);
      const dpr = ctx.getTransform().a;

      for (let i = 0; i < COUNT; i++) {
        const m = marks[i];
        const c = i % cols;
        const r = Math.floor(i / cols);
        const s = seg(t, 0.04 + m.wait * 0.24, 0.26 + m.wait * 0.28);
        const hx = mx + (area.x + c * cw - fx) * scale;
        const hy = my + (area.y + (r + 0.5) * ch - fy) * scale;
        if (s === 1 && (hx > w || hx + cw * scale < 0 || hy < -ch * scale || hy > h + ch * scale)) continue;
        const own = c === focus.c && r === focus.r;
        const alpha = lerp(0.2 + 0.5 * m.wait, own ? 1 : 0.72, s) * (1 - read);
        if (alpha <= 0.01) continue;
        const px = lerp(m.x * w + Math.sin(m.sway + t * 9) * 16, hx, s);
        const py = lerp(m.y * h + Math.cos(m.sway + t * 7) * 16, hy, s);
        const a = m.turn * (1 - s);
        const len = m.length * cw * lerp(m.size, scale, s);
        const th = thick * lerp(Math.min(2, m.size), scale ** 0.8, s);
        ctx.globalAlpha = alpha;
        if (own && s > 0.5) ctx.fillStyle = accent;
        const cos = Math.cos(a) * dpr;
        const sin = Math.sin(a) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, px * dpr, py * dpr);
        ctx.fillRect(0, -th / 2, len, th);
        if (own) ctx.fillStyle = ink;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (read > 0) {
        const bw = cw * scale;
        const bh = ch * scale;
        const size = clamp(bw / 17, 17, 27);
        const small = size * 0.62;
        ctx.textBaseline = 'alphabetic';
        for (let r = focus.r - 4; r <= focus.r + 4; r++) {
          for (let c = focus.c - 3; c <= focus.c + 3; c++) {
            const x = mx + (area.x + c * cw - fx) * scale;
            const y = my + (area.y + r * ch - fy) * scale;
            if (x > w || x + bw < 0 || y > area.y + area.h + 20 || y + bh < 0) continue;
            const own = c === focus.c && r === focus.r;
            const item = SAMPLES[(((r - focus.r) * 5 + (c - focus.c) * 2) % 9 + 9) % 9];
            ctx.globalAlpha = read * (own ? 1 : 0.34);
            ctx.fillStyle = own ? accent : ink;
            ctx.fillRect(x, y + 6, bw * 0.9, own ? 1.5 : 1);
            ctx.font = serif(size);
            ctx.fillText(item[0], x, y + size * 1.6);
            ctx.fillStyle = ink;
            ['For', 'Open', 'Cost'].forEach((name, n) => {
              const ly = y + size * 2.75 + n * small * 1.75;
              ctx.font = serif(small, true);
              ctx.fillText(name, x, ly);
              ctx.font = serif(small);
              ctx.fillText(item[n + 1], x + small * 4.2, ly);
            });
          }
        }
      }
      ctx.globalAlpha = 1;
      // The listings pass behind the caption.
      const fade = ctx.createLinearGradient(0, area.y + area.h - 10, 0, area.y + area.h + 46);
      fade.addColorStop(0, `${ground}00`);
      fade.addColorStop(1, ground);
      ctx.fillStyle = fade;
      ctx.fillRect(0, area.y + area.h - 10, w, h);

      // The line leaves as the rule over the open listing.
      if (t) {
        const x = mx - (cw * scale) / 2;
        const y = my - (ch * scale) / 2 + 6.75;
        return { points: [[x, y], [x + cw * scale * 0.9, y]], width: 1.5, color: accent };
      }
      // It arrives in pieces: each is one of the scraps.
      const segs = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        const m = marks[i];
        const x = m.x * w + Math.sin(m.sway) * 16;
        const y = m.y * h + Math.cos(m.sway) * 16;
        const length = m.length * cw * m.size;
        segs.set([x, y, x + Math.cos(m.turn) * length, y + Math.sin(m.turn) * length], i * 4);
      }
      return { segs, width: thick * 1.2, color: ink, alpha: 0.55, cap: 'butt' };
    },
  };
}
