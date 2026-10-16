import { EXPERIENCE } from '../../../content/portfolio.js';

const LINGUA = EXPERIENCE.find((e) => e.id === 'lingua');
const INK = '#2b2b33';

function card(ctx, x, y, w, h, fill, r = 14) {
  ctx.fillStyle = INK;
  roundRect(ctx, x + 5, y + 6, w, h, r);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, text, fill) {
  ctx.font = '700 15px Geist, sans-serif';
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, 26, 13);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillText(text, x + 12, y + 18);
  return w;
}

/* A stylized Lingua teacher dashboard, drawn rather than screenshotted.
   The figures come from the content file. */
export function drawLingua(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#fdf8ef';
  ctx.fillRect(0, 0, W, H);

  // Header.
  ctx.fillStyle = '#f6b04f';
  ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 62, W, 3);
  ctx.font = '900 30px Geist, sans-serif';
  ctx.fillText('LINGUA', 28, 43);
  pill(ctx, 190, 20, 'Spanish II · Period 3', '#fff6e6');
  ctx.font = '600 16px Geist, sans-serif';
  ctx.fillText('Ms. Rivera', W - 150, 40);
  ctx.beginPath();
  ctx.arc(W - 176, 35, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#ff8c42';
  ctx.fill();

  // Sidebar.
  const items = ['Dashboard', 'Assignments', 'Gradebook', 'Deo', 'Canvas sync'];
  items.forEach((item, i) => {
    const y = 104 + i * 52;
    if (i === 0) { card(ctx, 18, y - 26, 180, 40, '#5fb4f5', 10); }
    ctx.fillStyle = INK;
    ctx.font = `${i === 0 ? 800 : 600} 18px Geist, sans-serif`;
    ctx.fillText(item, 36, y);
  });

  // Stats from the content file.
  const stats = LINGUA.stats.slice(0, 3);
  stats.forEach((s, i) => {
    const x = 226 + i * 262;
    card(ctx, x, 90, 240, 96, ['#c9b5f5', '#8fe3c0', '#ffd27f'][i]);
    ctx.fillStyle = INK;
    ctx.font = '900 38px Geist, sans-serif';
    ctx.fillText(s.text || `${s.value.toLocaleString('en-US')}${s.suffix || ''}`, x + 18, 140);
    ctx.font = '600 17px Geist, sans-serif';
    ctx.fillText(s.label, x + 18, 170);
  });

  // Assignments.
  card(ctx, 226, 214, 500, 300, '#ffffff');
  ctx.fillStyle = INK;
  ctx.font = '800 22px Geist, sans-serif';
  ctx.fillText('Assignments', 248, 250);
  const rows = [['Oral · Mi familia', 'Graded', '#8fe3c0'], ['Writing · El fin de semana', 'Due Fri', '#ffd27f'], ['Reading · La ciudad', 'Graded', '#8fe3c0'], ['Listening · En el mercado', 'Draft', '#f9b8a8']];
  rows.forEach(([name, status, color], i) => {
    const y = 290 + i * 54;
    ctx.fillStyle = '#f4efe6';
    roundRect(ctx, 246, y - 22, 460, 42, 10);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '600 17px Geist, sans-serif';
    ctx.fillText(name, 262, y + 5);
    pill(ctx, 600, y - 13, status, color);
  });

  // Deo, the assistant: confirms before it acts.
  card(ctx, 752, 214, 250, 300, '#e9f4ff');
  ctx.fillStyle = INK;
  ctx.font = '800 22px Geist, sans-serif';
  ctx.fillText('Deo', 774, 250);
  ctx.font = '600 15px Geist, sans-serif';
  const bubble = (y, lines, fill) => {
    ctx.fillStyle = fill;
    roundRect(ctx, 770, y, 214, 26 + lines.length * 20, 12);
    ctx.fill();
    ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText(l, 784, y + 22 + i * 20));
  };
  bubble(268, ['Build a food unit with a', 'speaking task?'], '#ffffff');
  bubble(346, ['Ready: 6 activities,', 'rubric attached. Create?'], '#c9e6ff');
  card(ctx, 786, 454, 92, 36, '#ff8c42', 10);
  ctx.fillStyle = INK;
  ctx.font = '800 16px Geist, sans-serif';
  ctx.fillText('Confirm', 800, 478);

  // Rubric bars.
  card(ctx, 226, 540, 776, 74, '#ffffff');
  const bars = [['Pronunciation', 0.82, '#c9b5f5'], ['Vocabulary', 0.9, '#f9b8a8'], ['Grammar', 0.71, '#8fe3c0']];
  bars.forEach(([label, v, c], i) => {
    const x = 246 + i * 252;
    ctx.fillStyle = INK;
    ctx.font = '700 14px Geist, sans-serif';
    ctx.fillText(label.toUpperCase(), x, 568);
    ctx.fillStyle = '#efe9df';
    roundRect(ctx, x, 580, 220, 14, 7);
    ctx.fill();
    ctx.fillStyle = c;
    roundRect(ctx, x, 580, 220 * v, 14, 7);
    ctx.fill();
  });
}
