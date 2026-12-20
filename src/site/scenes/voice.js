/* Qualcomm: a voice message becomes words, the words that matter light up,
   and they become a calendar event. The message's bars turn into the week. */
import { box } from './thread.js';
import { clamp, lerp, random, seg, serif } from './util.js';

// [text, role]. Roles are where a phrase lands in the event.
const SAID = [
  ['Hey!'], ['Are'], ['we'], ['still'], ['on'], ['for'], ['lunch', 'title'], ['Thursday', 'day'], ['at'], ['noon?', 'time'],
  ['Let’s'], ['do'], ['the taco place on Fifth', 'place'], ['this'], ['time.'],
];
const BARS = 110;

export default function voice() {
  const rand = random(12);
  // Loudness: one swell per word, with breath between sentences.
  const bars = Array.from({ length: BARS }, (_, i) => {
    const u = i / BARS;
    const word = Math.abs(Math.sin(u * Math.PI * 13.5 + Math.sin(u * 19) * 0.8));
    const breath = u > 0.04 && Math.abs(u - 0.585) > 0.02 && u < 0.965 ? 1 : 0.12;
    return clamp((0.12 + word * (0.45 + rand() * 0.55)) * breath, 0.04, 1);
  });
  return {
    draw(ctx, { area, narrow, ink, accent, ground }, t) {
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const heard = clamp((t - 0.03) / 0.34);
      const pick = seg(t, 0.4, 0.52);
      const move = seg(t, 0.54, 0.8);

      const size = clamp(area.w * 0.034, 21, 44);
      const wrap = Math.min(area.w * (narrow ? 1 : 0.74), size * 24);
      const left = area.x + (area.w - wrap) / 2;
      ctx.font = serif(size);
      const gap = ctx.measureText(' ').width;
      let x = 0;
      let row = 0;
      const placed = SAID.map(([text, role], i) => {
        const w = ctx.measureText(text).width;
        if (x + w > wrap && x) { x = 0; row += 1; }
        const p = { text, role, x: left + x, row, w, when: (i + 0.4) / SAID.length };
        x += w + gap;
        return p;
      });
      const textTop = area.y + area.h * 0.4 - row * size * 0.72;

      // The week: five days (three on a phone), noon in the middle.
      const days = narrow ? ['Wed', 'Thu', 'Fri'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
      const cal = { w: area.w, y: area.y + area.h * 0.1, h: area.h * 0.86 };
      cal.x = area.x + (area.w - cal.w) / 2;
      const col = cal.w / days.length;
      const hour = cal.h / 5;
      const thursday = cal.x + days.indexOf('Thu') * col;
      const small = narrow ? 13 : clamp(col / 11.5, 15, 21);
      const slots = {
        title: [thursday + 14, cal.y + hour * 1.5 + small * 2.1, small * 1.5],
        time: [thursday + 14, cal.y + hour * 1.5 + small * 3.9, small],
        place: [thursday + 14, cal.y + hour * 1.5 + small * 5.4, small],
        day: [thursday + 14, cal.y - 12, small],
      };

      // Bars, then the lines between days.
      const waveY = area.y + area.h * 0.76;
      const reach = area.h * 0.15;
      const step = wrap / BARS;
      for (let i = 0; i < BARS; i++) {
        const edge = Math.round((i / (BARS - 1)) * days.length);
        const keeps = Math.round((edge / days.length) * (BARS - 1)) === i;
        const said = i / BARS < heard;
        const half = bars[i] * reach * (said ? 1 : 0.55);
        const alpha = said ? 1 : 0.32;
        ctx.fillStyle = ink;
        if (keeps) {
          ctx.globalAlpha = lerp(alpha, 0.28, move);
          const bx = lerp(left + i * step, cal.x + edge * col, move);
          const y0 = lerp(waveY - half, cal.y, move);
          const y1 = lerp(waveY + half, cal.y + cal.h, move);
          const bw = lerp(step * 0.46, 1, move);
          ctx.fillRect(bx, y0, bw, y1 - y0);
        } else if (move < 1) {
          ctx.globalAlpha = alpha * (1 - move);
          ctx.fillRect(left + i * step, waveY - half * (1 - move), step * 0.46, half * 2 * (1 - move));
        }
      }
      ctx.globalAlpha = move * 0.16;
      for (let i = 0; i <= 5; i++) ctx.fillRect(cal.x, cal.y + i * hour, cal.w * move, 1);
      ctx.globalAlpha = seg(move, 0.6, 1) * 0.6;
      ctx.font = serif(small);
      days.forEach((d, i) => { if (d !== 'Thu') ctx.fillText(d, cal.x + i * col + 14, cal.y - 12); });
      ctx.globalAlpha = 1;

      // The event opens under the words as they arrive.
      const block = seg(t, 0.68, 0.86);
      if (block > 0) {
        ctx.fillStyle = accent;
        const bh = Math.max(hour * 2, small * 7.9) * block;
        ctx.beginPath();
        ctx.roundRect(thursday + 4, cal.y + hour * 1.5, col - 8, bh, 8);
        ctx.fill();
      }

      for (const p of placed) {
        const shown = clamp((heard * 1.06 - p.when) * 14);
        if (!shown) continue;
        const y = textTop + p.row * size * 1.45;
        if (!p.role) {
          ctx.globalAlpha = shown * (1 - pick * 0.82) * (1 - seg(move, 0, 0.4));
          ctx.fillStyle = ink;
          ctx.font = serif(size);
          ctx.fillText(p.text, p.x, y + (1 - shown) * 12);
          continue;
        }
        const [tx, ty, ts] = slots[p.role];
        const px = lerp(p.x, tx, move);
        const py = lerp(y + (1 - shown) * 12, ty, move);
        const fs = lerp(size, ts, move);
        ctx.globalAlpha = shown;
        ctx.font = serif(fs);
        ctx.fillStyle = p.role === 'day' ? (pick > 0.5 ? accent : ink) : block > 0.35 ? ground : pick > 0.5 ? accent : ink;
        const late = move > 0.82;
        const words = { title: 'Lunch', time: '12:00 PM', day: 'Thu', place: 'the taco place on Fifth' };
        const text = late ? words[p.role] : p.text;
        if (p.role === 'place' && late && ctx.measureText(text).width > col - 26) {
          ctx.fillText('the taco place', px, py);
          ctx.fillText('on Fifth', px, py + fs * 1.35);
        } else ctx.fillText(text, px, py);
        if (pick > 0 && move < 0.4) {
          ctx.globalAlpha = 1 - move / 0.4;
          ctx.fillRect(p.x, y + size * 0.24, p.w * pick, 1.5);
        }
      }
      ctx.globalAlpha = 1;

      // The line arrives as the voice and leaves as the outline of the event.
      if (t) return { points: box(thursday + 4, cal.y + hour * 1.5, col - 8, Math.max(hour * 2, small * 7.9), 8), width: 2.5, color: accent };
      const points = bars.flatMap((b, i) => {
        const at = left + (i + 0.23) * step;
        const half = b * reach * 0.55;
        return [[at, waveY], [at, waveY - half], [at, waveY + half], [at, waveY]];
      });
      return { points, width: Math.max(1.2, step * 0.46), color: ink, alpha: 0.5 };
    },
  };
}
