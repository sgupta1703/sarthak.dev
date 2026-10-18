import { PROJECTS } from '../../../content/portfolio.js';

/* Index cards for the corkboard, one per project. Each atlas cell holds a
   card face; the front shows the name, period, a line and the stack, the
   back shows the bullets (seen when a card flips). */
export const CARD_COLS = 4;
export const CARD_ROWS = 2;
// The board has room for eight cards: the first eight projects get pinned.
// The rest still have their 2D cards, files in ~/projects and JARVIS answers.
export const PINNED = PROJECTS.slice(0, CARD_COLS * CARD_ROWS);
export const CARD_PX = [512, 307];
const BANDS = ['#e85d4a', '#3d8bd9', '#e8a33d', '#4aa772', '#9b6ad6', '#d9558b', '#3dbdc4', '#7a8a3d'];

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lines === maxLines - 1) { ctx.fillText(`${line}…`, x, y + lines * lineHeight); return lines + 1; }
      ctx.fillText(line, x, y + lines * lineHeight);
      line = words[i];
      lines++;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y + lines * lineHeight);
  return lines + 1;
}

function paper(ctx, x, y, w, h) {
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(80, 140, 200, 0.22)';
  ctx.lineWidth = 2;
  for (let ly = y + 92; ly < y + h - 10; ly += 30) { ctx.beginPath(); ctx.moveTo(x, ly); ctx.lineTo(x + w, ly); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(220, 80, 80, 0.35)';
  ctx.beginPath(); ctx.moveTo(x + 34, y); ctx.lineTo(x + 34, y + h); ctx.stroke();
}

export function drawCardFront(ctx, x, y, project, i) {
  const [w, h] = CARD_PX;
  paper(ctx, x, y, w, h);
  ctx.fillStyle = BANDS[i % BANDS.length];
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = '#1d1f24';
  // Long names shrink to clear the date on the right.
  ctx.font = '500 20px "Geist Mono", monospace';
  const room = w - 22 - ctx.measureText(project.period).width - 18 - 50;
  ctx.font = '800 46px Geist, sans-serif';
  const size = Math.min(46, Math.floor((46 * room) / ctx.measureText(project.name).width));
  ctx.font = `800 ${size}px Geist, sans-serif`;
  ctx.fillText(project.name, x + 50, y + 70);
  ctx.font = '500 20px "Geist Mono", monospace';
  ctx.fillStyle = '#5b6068';
  ctx.textAlign = 'right';
  ctx.fillText(project.period, x + w - 22, y + 66);
  ctx.textAlign = 'left';
  if (project.award) {
    ctx.fillStyle = '#c8901e';
    ctx.font = '700 20px Geist, sans-serif';
    ctx.fillText(`★ ${project.award}`, x + 50, y + 106);
  }
  ctx.fillStyle = '#2a2d33';
  ctx.font = '500 22px Geist, sans-serif';
  wrapText(ctx, project.desc, x + 50, y + (project.award ? 138 : 114), w - 74, 29, project.award ? 3 : 4);
  ctx.font = '500 17px "Geist Mono", monospace';
  ctx.fillStyle = '#3d8bd9';
  wrapText(ctx, project.stack.join(' · '), x + 50, y + h - 30, w - 70, 22, 1);
}

export function drawCardBack(ctx, x, y, project, i) {
  const [w, h] = CARD_PX;
  paper(ctx, x, y, w, h);
  ctx.fillStyle = BANDS[i % BANDS.length];
  ctx.fillRect(x, y + h - 10, w, 10);
  ctx.fillStyle = '#1d1f24';
  ctx.font = '800 30px Geist, sans-serif';
  ctx.fillText(project.name, x + 50, y + 52);
  ctx.font = '500 18px Geist, sans-serif';
  let line = 0;
  for (const b of project.bullets) {
    ctx.fillText('–', x + 50, y + 92 + line * 25);
    line += wrapText(ctx, b, x + 74, y + 92 + line * 25, w - 98, 25, 4);
    line += 0.5;
  }
}

/* Fronts in the top half of the atlas, backs in the bottom half. */
export function drawCardAtlas(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  PINNED.forEach((p, i) => {
    const cx = (i % CARD_COLS) * CARD_PX[0];
    const cy = Math.floor(i / CARD_COLS) * CARD_PX[1];
    drawCardFront(ctx, cx, cy, p, i);
    drawCardBack(ctx, cx, cy + CARD_ROWS * CARD_PX[1], p, i);
  });
}
