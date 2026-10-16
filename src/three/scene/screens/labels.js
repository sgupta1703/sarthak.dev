import { PROFILE } from '../../../content/portfolio.js';

export const HAND = '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive';

/* An invented, unbranded cold brew can label (wraps around the lathe). */
export function drawCanLabel(canvas, { base = '#1f2a44', accent = '#f2a65a', name = 'NIGHT SHIFT', sub = 'cold brew · no. 7' } = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#b9bdc2';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = base;
  ctx.fillRect(0, H * 0.12, W, H * 0.76);
  ctx.fillStyle = accent;
  ctx.fillRect(0, H * 0.66, W, H * 0.06);
  ctx.textAlign = 'center';
  for (const x of [W * 0.25, W * 0.75]) {
    ctx.fillStyle = '#f3efe6';
    ctx.font = '900 92px Geist, sans-serif';
    ctx.fillText(name.split(' ')[0], x, H * 0.4);
    ctx.fillText(name.split(' ').slice(1).join(' '), x, H * 0.4 + 88);
    ctx.font = '500 34px "Geist Mono", monospace';
    ctx.fillStyle = accent;
    ctx.fillText(sub, x, H * 0.82);
  }
  ctx.textAlign = 'left';
}

/* The sticky note on the monitor: a hello and the email. */
export function drawSticky(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#fde58a');
  g.addColorStop(1, '#f6d361');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  ctx.fillRect(0, 0, W, H * 0.12);
  ctx.fillStyle = '#2b2a33';
  ctx.font = `700 64px ${HAND}`;
  ctx.fillText('say hi!', 34, 130);
  const [user, domain] = PROFILE.email.split('@');
  ctx.font = `500 30px ${HAND}`;
  ctx.fillText(`${user}`, 34, 200);
  ctx.fillText(`@${domain}`, 34, 240);
  ctx.font = `500 26px ${HAND}`;
  ctx.fillText('in · gh  →', 34, 300);
}

/* The résumé notebook's cover label. */
export function drawNotebookLabel(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#efe8d8';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#b9ab8f';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.fillStyle = '#26252b';
  ctx.font = `700 54px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.fillText('résumé', W / 2, H * 0.52);
  ctx.font = '500 22px "Geist Mono", monospace';
  ctx.fillText(`${PROFILE.name} · ${PROFILE.resumeUpdated}`, W / 2, H * 0.8);
}

/* Lines of a legal pad, with a scribbled to-do. */
export function drawNotepad(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#f6e98f';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(70, 120, 190, 0.45)';
  ctx.lineWidth = 2;
  for (let y = 110; y < H; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(210, 60, 60, 0.6)';
  ctx.beginPath(); ctx.moveTo(70, 0); ctx.lineTo(70, H); ctx.stroke();
  ctx.fillStyle = '#2b3a67';
  ctx.font = `500 28px ${HAND}`;
  ['todo:', '- ship 3D desk', '- sleep?', '- rain sounds on'].forEach((t, i) => ctx.fillText(t, 84, 100 + i * 34));
}
