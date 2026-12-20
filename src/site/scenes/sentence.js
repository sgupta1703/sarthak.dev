/* Lingua: what's inside a sentence. It spreads into words, each word shows
   its sound, sense and kind, the verb splits in two, and the pieces reconnect
   as English, in English's order. */
import { clamp, curve, lerp, seg, serif } from './util.js';

const WORDS = [
  { es: '¿Qué', ipa: 'ke', en: 'what', kind: 'question word', to: [0] },
  { es: 'te', ipa: 'te', en: 'to you', kind: 'pronoun', to: [2] },
  { es: 'gustaría', split: ['gustar', 'ía'], means: ['to please', 'would'], ipa: 'gustaˈɾia', en: 'it would please', kind: 'verb, conditional', to: [3, 1] },
  { es: 'comer', ipa: 'koˈmeɾ', en: 'to eat', kind: 'verb, infinitive', to: [4] },
  { es: 'hoy?', ipa: 'oi', en: 'today', kind: 'adverb', to: [5] },
];
/* A rule under a sentence. It's where the page's line arrives, and where it leaves from. */
function rule(ctx, x0, x1, y, color, alpha) {
  if (alpha > 0) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x0, y - 1, x1 - x0, 2);
    ctx.globalAlpha = 1;
  }
  return { points: [[x0, y], [x1, y]], width: 2, color };
}
const ENGLISH = ['What', 'would', 'you', 'like', 'to eat', 'today?'];

export default function sentence() {
  return {
    draw(ctx, { area, narrow, ink, accent }, t) {
      ctx.textBaseline = 'alphabetic';
      const spread = seg(t, 0.06, 0.36);
      const open = seg(t, 0.44, 0.62);
      const join = clamp((t - 0.58) / 0.48); // the curves finish just as the rule under the English starts
      ctx.font = serif(100);
      const at100 = WORDS.map((w) => ctx.measureText(w.es).width);
      const space = ctx.measureText(' ').width;
      const line = at100.reduce((a, b) => a + b, 0) + space * 4;
      const big = Math.min(((narrow ? 0.96 : 0.94) * area.w) / line, (area.h * 0.34) / 100) * 100;

      if (narrow) {
        const row = area.h / 6.4;
        const small = Math.min(big, 34);
        let x = area.x + (area.w - (line * big) / 100) / 2;
        const first = rule(ctx, x, x + (line * big) / 100, area.y + area.h * 0.5 + big * 0.36, ink, 1 - seg(t, 0, 0.1));
        WORDS.forEach((w, i) => {
          const size = lerp(big, small, spread);
          const px = lerp(x, area.x, spread);
          const py = lerp(area.y + area.h * 0.5, area.y + row * (i + 0.65), spread);
          x += ((at100[i] + space) * big) / 100;
          ctx.font = serif(size);
          ctx.fillStyle = ink;
          if (w.split) {
            ctx.fillText(w.split[0], px, py);
            ctx.fillStyle = open > 0.5 ? accent : ink;
            ctx.fillText(w.split[1], px + ctx.measureText(w.split[0]).width + open * 8, py);
          } else ctx.fillText(w.es, px, py);
          const show = seg(t, 0.26 + i * 0.035, 0.4 + i * 0.035);
          ctx.globalAlpha = show;
          ctx.fillStyle = ink;
          const dx = area.x + area.w * 0.5;
          ctx.font = serif(17);
          ctx.fillText(w.en, dx, py - 8);
          ctx.globalAlpha = show * 0.65;
          ctx.font = serif(13, true);
          ctx.fillText(w.split && open > 0.5 ? 'gustar + ía' : w.kind, dx, py + 11);
          ctx.globalAlpha = 1;
        });
        // The English arrives a word at a time, in English's order.
        ctx.fillStyle = accent;
        ctx.font = serif(Math.min(21, area.w / 15.5));
        let ex = area.x;
        ENGLISH.forEach((word, k) => {
          ctx.globalAlpha = seg(t, 0.62 + k * 0.05, 0.7 + k * 0.05);
          ctx.fillText(word, ex, area.y + row * 6.05 + (1 - ctx.globalAlpha) * 6);
          ex += ctx.measureText(`${word} `).width;
        });
        ctx.globalAlpha = 1;
        const last = rule(ctx, area.x, ex - ctx.measureText(' ').width, area.y + row * 6.05 + 9, accent, seg(t, 0.9, 1));
        return t ? last : first;
      }

      const size = lerp(big, big * 0.64, spread);
      const k = size / 100;
      const label = Math.max(14, Math.min(21, area.w / 58));
      // Columns wide enough for a word and everything under it.
      ctx.font = serif(label);
      const need = WORDS.map((w, i) => Math.max((at100[i] * big * 0.64) / 100 + (w.split ? open * big * 0.2 : 0), ctx.measureText(w.kind).width, ctx.measureText(w.en).width));
      const gap = Math.max(18, (area.w * 0.94 - need.reduce((a, b) => a + b, 0)) / 4);
      const span = need.reduce((a, b) => a + b, 0) + Math.min(gap, 90) * 4;
      let inline = area.x + (area.w - line * k) / 2;
      let column = area.x + (area.w - span) / 2;
      const top = lerp(area.y + area.h * 0.5 + size * 0.25, area.y + area.h * 0.3, spread);

      const first = rule(ctx, inline, inline + line * k, top + size * 0.36, ink, 1 - seg(t, 0, 0.1));

      // The English line, measured first so the curves know where to land.
      const esize = big * 0.5;
      ctx.font = serif(esize);
      const egap = ctx.measureText(' ').width * 1.35;
      const ew = ENGLISH.map((w) => ctx.measureText(w).width);
      let ex = area.x + (area.w - ew.reduce((a, b) => a + b, 0) - egap * 5) / 2;
      const ey = area.y + area.h * 0.95;
      const english = ENGLISH.map((w, i) => { const at = ex; ex += ew[i] + egap; return { w, x: at, mid: at + ew[i] / 2 }; });
      const under = top + label * 5.9;

      WORDS.forEach((w, i) => {
        const x = lerp(inline, column, spread);
        inline += (at100[i] + space) * k;
        column += need[i] + Math.min(gap, 90);
        ctx.font = serif(size);
        const from = [];
        if (w.split) {
          const first = ctx.measureText(w.split[0]).width;
          const second = ctx.measureText(w.split[1]).width;
          const apart = open * big * 0.2;
          ctx.fillStyle = ink;
          ctx.fillText(w.split[0], x, top);
          ctx.fillStyle = open > 0.02 ? accent : ink;
          ctx.fillText(w.split[1], x + first + apart, top);
          from.push(x + first / 2, x + first + apart + second / 2);
          // Brackets over the two halves, each with what it adds.
          ctx.globalAlpha = open;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.25;
          [[x, first, w.means[0]], [x + first + apart, second, w.means[1]]].forEach(([bx, bw, text]) => {
            const by = top - size * 0.98;
            ctx.beginPath();
            ctx.moveTo(bx, by + 7);
            ctx.lineTo(bx, by);
            ctx.lineTo(bx + bw * open, by);
            ctx.lineTo(bx + bw * open, by + 7);
            ctx.stroke();
            ctx.font = serif(label, true);
            ctx.textAlign = 'center';
            ctx.fillStyle = accent;
            ctx.fillText(text, bx + bw / 2, by - 10);
            ctx.textAlign = 'left';
          });
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = ink;
          ctx.fillText(w.es, x, top);
          from.push(x + ctx.measureText(w.es).width / 2);
        }
        const show = seg(t, 0.2 + i * 0.035, 0.36 + i * 0.035);
        const drop = (1 - show) * 14;
        ctx.globalAlpha = show;
        ctx.fillStyle = ink;
        ctx.font = serif(label, true);
        ctx.fillText(`/${w.ipa}/`, x, top + label * 2.1 - drop);
        ctx.font = serif(label);
        ctx.fillText(w.en, x, top + label * 3.6 - drop);
        ctx.globalAlpha = show * 0.6;
        ctx.fillText(w.kind, x, top + label * 5 - drop);
        ctx.globalAlpha = 1;

        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        w.to.forEach((target, n) => {
          const part = seg(join, 0.06 * i + n * 0.1, 0.5 + 0.06 * i + n * 0.1);
          const a = [w.split ? from[n] : x + Math.min(from[0] - x, need[i] / 2), under];
          const b = [english[target].mid, ey - esize * 0.92];
          const bend = (b[1] - a[1]) * 0.5;
          curve(ctx, a, [a[0], a[1] + bend], [b[0], b[1] - bend], b, part);
          ctx.globalAlpha = seg(part, 0.7, 1);
          ctx.font = serif(esize);
          ctx.fillStyle = ink;
          ctx.fillText(english[target].w, english[target].x, ey);
          ctx.globalAlpha = 1;
        });
      });
      const last = rule(ctx, english[0].x, english[5].x + ew[5], ey + esize * 0.34, accent, seg(t, 0.9, 1));
      return t ? last : first;
    },
  };
}
