import { drawLockScreen } from './phone';

/* The phone's wake demo: the on-device pipeline from the Qualcomm role.
   A voice message arrives, plays, is transcribed and read by an on-device
   model; the meeting lands in the calendar; nothing leaves the phone.
   The message itself is an invented example. */

export const DEMO_LENGTH = 7.2;
const MESSAGE = 'Can we meet Thursday at 3 at the library?';
const FIELDS = [['DATE', 'Thursday'], ['TIME', '3:00 PM'], ['PLACE', 'Library']];

const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

function round(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function card(ctx, x, y, w, h, alpha = 1, fill = 'rgba(28, 33, 44, 0.92)') {
  ctx.save();
  ctx.globalAlpha = alpha;
  round(ctx, x, y, w, h, 26);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function mic(ctx, x, y, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.14;
  ctx.lineCap = 'round';
  round(ctx, x - s * 0.18, y - s * 0.5, s * 0.36, s * 0.62, s * 0.18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - s * 0.05, s * 0.32, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.moveTo(x, y + s * 0.27);
  ctx.lineTo(x, y + s * 0.45);
  ctx.stroke();
  ctx.restore();
}

export function drawPhoneDemo(ctx, w, h, t) {
  drawLockScreen(ctx, w, h);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * seg(t, 0.4, 1.2)})`;
  ctx.fillRect(0, 0, w, h);
  const x = 26;
  const cw = w - 52;

  // 1. The voice message arrives.
  const arrive = ease(seg(t, 0.5, 1.1));
  if (arrive > 0) {
    const y = 330 - (1 - arrive) * 80;
    const open = ease(seg(t, 1.3, 1.8));
    const ch = 118 + open * 150;
    card(ctx, x, y, cw, ch, arrive);
    ctx.globalAlpha = arrive;
    ctx.fillStyle = '#5ac8fa';
    round(ctx, x + 20, y + 22, 44, 44, 12);
    ctx.fill();
    mic(ctx, x + 42, y + 46, 30, '#0b1220');
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 26px Geist, sans-serif';
    ctx.fillText('Messages', x + 80, y + 46);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '400 22px Geist, sans-serif';
    ctx.fillText('now', x + cw - 62, y + 46);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '500 24px Geist, sans-serif';
    ctx.fillText('Voice message · 0:07', x + 80, y + 84);
    // 2. It plays: a waveform, then the words.
    if (open > 0) {
      ctx.globalAlpha = arrive * open;
      const play = seg(t, 1.8, 3.4);
      for (let i = 0; i < 34; i++) {
        const bx = x + 26 + i * ((cw - 52) / 34);
        const amp = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.43 + 1))) * 38;
        const live = i / 34 < play ? 1 : 0.35;
        const wob = live === 1 && i / 34 > play - 0.08 ? 1 + 0.3 * Math.sin(t * 30 + i) : 1;
        ctx.fillStyle = live === 1 ? '#5ac8fa' : 'rgba(255,255,255,0.35)';
        round(ctx, bx, y + 150 - (amp * wob) / 2, 6, amp * wob, 3);
        ctx.fill();
      }
      const words = Math.floor(MESSAGE.length * seg(t, 2.0, 3.4));
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 400 24px Geist, sans-serif';
      ctx.fillText(`“${MESSAGE.slice(0, words)}${words < MESSAGE.length ? '' : '”'}`, x + 24, y + 228);
    }
    ctx.globalAlpha = 1;
  }

  // 3. The on-device model reads it.
  const read = ease(seg(t, 3.5, 3.9));
  if (read > 0) {
    const y = 640;
    card(ctx, x, y, cw, 170, read, 'rgba(18, 40, 52, 0.94)');
    ctx.globalAlpha = read;
    ctx.fillStyle = '#7fe3c4';
    ctx.font = '600 20px "Geist Mono", monospace';
    const dots = '.'.repeat(1 + (Math.floor(t * 4) % 3));
    ctx.fillText(t < 4.6 ? `ON-DEVICE MODEL · reading${dots}` : 'ON-DEVICE MODEL · done', x + 24, y + 42);
    FIELDS.forEach(([k, val], i) => {
      const a = ease(seg(t, 3.9 + i * 0.25, 4.3 + i * 0.25));
      ctx.globalAlpha = read * a;
      const fx = x + 24 + i * ((cw - 48) / 3);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '500 18px "Geist Mono", monospace';
      ctx.fillText(k, fx, y + 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 26px Geist, sans-serif';
      ctx.fillText(val, fx, y + 128);
    });
    ctx.globalAlpha = 1;
  }

  // 4. The meeting lands in the calendar.
  const cal = ease(seg(t, 4.9, 5.4));
  if (cal > 0) {
    const y = 834;
    card(ctx, x, y, cw, 112, cal, 'rgba(255, 255, 255, 0.95)');
    ctx.globalAlpha = cal;
    ctx.fillStyle = '#ff3b30';
    round(ctx, x + 20, y + 22, 66, 70, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px Geist, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THU', x + 53, y + 48);
    ctx.font = '700 30px Geist, sans-serif';
    ctx.fillText('3', x + 53, y + 82);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111';
    ctx.font = '600 25px Geist, sans-serif';
    ctx.fillText('Event added to Calendar', x + 104, y + 50);
    ctx.fillStyle = '#555';
    ctx.font = '400 22px Geist, sans-serif';
    ctx.fillText('Meeting · 3:00 PM · Library', x + 104, y + 84);
    ctx.globalAlpha = 1;
  }

  // 5. And none of it left the phone.
  const done = ease(seg(t, 5.9, 6.4));
  if (done > 0) {
    ctx.globalAlpha = done;
    ctx.fillStyle = '#7fe3c4';
    ctx.font = '600 22px "Geist Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('✓ processed on-device', w / 2, 980);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}

/* A notification now and then, so the phone feels alive. */
export function drawPing(ctx, w, h) {
  drawLockScreen(ctx, w, h);
  card(ctx, 26, 330, w - 52, 104, 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 25px Geist, sans-serif';
  ctx.fillText('Calendar', 100, 372);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '400 23px Geist, sans-serif';
  ctx.fillText('Sleep · overdue', 100, 408);
  ctx.fillStyle = '#ff9f0a';
  round(ctx, 46, 352, 40, 40, 10);
  ctx.fill();
}
