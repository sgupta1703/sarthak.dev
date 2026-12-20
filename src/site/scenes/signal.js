/* EdgeAI: a radio wave carries symbols in how tall and how shifted it is.
   Each stretch of the wave folds into the dot a receiver reads it as: tidy in
   a simulator, scattered on a real radio, where some land in the wrong box. */
import { N } from './thread.js';
import { clamp, gaussian, lerp, random, seg, serif } from './util.js';

const DOTS = 3600;
const SYMBOLS = 9;
const LEVELS = [-3, -1, 1, 3];

export default function signal() {
  const rand = random(9);
  const sent = Array.from({ length: SYMBOLS }, () => [LEVELS[Math.floor(rand() * 4)], LEVELS[Math.floor(rand() * 4)]]);
  const read = (v) => clamp(Math.round((v + 3) / 2) * 2 - 3, -3, 3);
  const turn = 0.1;
  const dots = Array.from({ length: DOTS }, (_, i) => {
    const u = i / DOTS;
    const [I, Q] = sent[Math.floor(u * SYMBOLS)];
    // The wave shows a few symbols; the dots go on to cover all sixteen places.
    const to = [LEVELS[i % 4], LEVELS[Math.floor(i / 4) % 4]];
    const noise = [gaussian(rand), gaussian(rand)];
    const far = [
      to[0] * Math.cos(turn) - to[1] * Math.sin(turn) + noise[0] * 0.4,
      to[0] * Math.sin(turn) + to[1] * Math.cos(turn) + noise[1] * 0.4,
    ].map((v) => v * 0.97);
    const phase = u * SYMBOLS * 4 * Math.PI;
    return {
      u,
      wave: (I * Math.cos(phase) - Q * Math.sin(phase)) / 4.25,
      near: [to[0] + noise[0] * 0.055, to[1] + noise[1] * 0.055],
      far,
      real: Math.floor(i / 16) % 2 === 1,
      wait: rand(),
      wrong: read(far[0]) !== to[0] || read(far[1]) !== to[1],
    };
  });
  return {
    draw(ctx, { area, narrow, ink, accent, warn }, t) {
      const part = seg(t, 0.5, 0.71);
      const noise = seg(t, 0.68, 0.92);
      const boxes = seg(t, 0.38, 0.52);
      const label = narrow ? 14 : 18;
      // One grid splits into two: side by side, or one above the other on a phone.
      const under = label * 2.4;
      const gap = narrow ? under : area.w * 0.07;
      const full = Math.min(area.h - under, area.w * (narrow ? 0.92 : 1));
      const half = narrow ? Math.min(full, area.h / 2 - under) : Math.min(full, (area.w - gap) / 2);
      const side = lerp(full, half, part);
      const shift = (part * (half + gap)) / 2;
      const center = [area.x + area.w / 2, area.y + (area.h - under) / 2];
      const left = narrow ? [center[0], center[1] - shift] : [center[0] - shift, center[1]];
      const right = narrow ? [center[0], center[1] + shift] : [center[0] + shift, center[1]];
      const unit = side / 8;

      // The receiver's grid: sixteen boxes, one per symbol.
      if (boxes > 0) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        for (const [cx, mid] of part > 0 ? [left, right] : [left]) {
          ctx.globalAlpha = boxes * 0.26;
          ctx.beginPath();
          for (let i = 0; i <= 4; i++) {
            const o = (i - 2) * 2 * unit;
            ctx.moveTo(cx + o, mid - side / 2);
            ctx.lineTo(cx + o, mid - side / 2 + side * boxes);
            ctx.moveTo(cx - side / 2, mid + o);
            ctx.lineTo(cx - side / 2 + side * boxes, mid + o);
          }
          ctx.stroke();
        }
      }

      const r = narrow ? 1.2 : 1.7;
      const bigger = r * lerp(1, 1.7, seg(noise, 0.75, 1));
      const reach = area.h * 0.36;
      const good = new Path2D();
      const bad = new Path2D();
      for (const d of dots) {
        const f = seg(t, 0.12 + d.u * 0.16 + d.wait * 0.04, 0.32 + d.u * 0.16 + d.wait * 0.04);
        const n = d.real ? noise : 0;
        const at = d.real ? right : left;
        const px = at[0] + lerp(d.near[0], d.far[0], n) * unit;
        const py = at[1] - lerp(d.near[1], d.far[1], n) * unit;
        // Dots swing over on an arc instead of cutting straight across.
        const arc = Math.sin(f * Math.PI) * area.h * 0.1 * (d.u - 0.5);
        const x = lerp(area.x + d.u * area.w, px, f);
        const y = lerp(area.y + area.h * 0.5 - d.wave * reach, py, f) + arc;
        const miss = d.real && d.wrong && noise > 0.75;
        const path = miss ? bad : good;
        const size = miss ? bigger : r;
        path.moveTo(x + size, y);
        path.arc(x, y, size, 0, 6.2832);
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = accent;
      ctx.fill(good);
      ctx.globalAlpha = 1;
      ctx.fillStyle = warn;
      ctx.fill(bad);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = serif(label);
      ctx.fillStyle = ink;
      const below = side / 2 + label * 1.75;
      ctx.globalAlpha = 1 - seg(t, 0.08, 0.16);
      ctx.fillText('A radio wave', area.x + area.w / 2, area.y + area.h * 0.98);
      ctx.globalAlpha = seg(t, 0.62, 0.74);
      ctx.fillText('In simulation, every dot lands in its box', left[0], left[1] + below);
      ctx.globalAlpha = seg(t, 0.78, 0.92);
      ctx.fillText('On a real radio, some don’t', right[0], right[1] + below);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';

      // The line arrives as the wave and leaves as loose dots.
      if (!t) {
        const points = dots.filter((_, i) => i % 4 === 0).map((d) => [area.x + d.u * area.w, area.y + area.h * 0.5 - d.wave * reach]);
        return { points, width: r * 1.5, color: accent };
      }
      const segs = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        const d = dots[Math.floor((i * DOTS) / N)];
        const at = d.real ? right : left;
        const [I, Q] = d.real ? d.far : d.near;
        segs.set([at[0] + I * unit, at[1] - Q * unit, at[0] + I * unit + 0.05, at[1] - Q * unit], i * 4);
      }
      return { segs, width: r * 2, color: accent };
    },
  };
}
