/* The submarine: it keeps track of itself by bouncing sound off the sea floor
   (a Doppler velocity log: four beams, two ahead and two behind). Every echo
   is a fix. Between fixes, where it thinks it is drifts away from where it is.
   As the pings speed up to ten a second, the dashed outline of its guess stops
   wandering and sits on the sub. */
import { clamp, lerp, random, seg, serif, smooth } from './util.js';

const T = 14; // the seconds the scene covers
const BEAMS = [-0.5, -0.28, 0.28, 0.5]; // radians from straight down
const TRAVEL = 0.16; // how long a ping takes to reach the floor and come back
const rate = (s) => lerp(1, 10, smooth(clamp((s / T - 0.1) / 0.6))); // pings a second
const PINGS = [];
for (let s = 0.5; s < T; s += 1 / rate(s)) PINGS.push(s);
/* The last ping whose echo is back by time s, or -1. */
const lastFix = (s) => {
  let i = -1;
  while (i + 1 < PINGS.length && PINGS[i + 1] + TRAVEL <= s) i += 1;
  return i;
};

/* Side view, nose to the right: a hull, a sail, a rudder, a port, and the
   sensor underneath. */
function hull(ctx, x, y, size) {
  ctx.beginPath();
  ctx.roundRect(x - size / 2, y - size * 0.15, size, size * 0.3, size * 0.15);
  ctx.moveTo(x - size * 0.13, y - size * 0.15);
  ctx.lineTo(x - size * 0.07, y - size * 0.27);
  ctx.lineTo(x + size * 0.09, y - size * 0.27);
  ctx.lineTo(x + size * 0.13, y - size * 0.15);
  ctx.moveTo(x - size * 0.48, y - size * 0.05);
  ctx.lineTo(x - size * 0.62, y - size * 0.15);
  ctx.lineTo(x - size * 0.62, y + size * 0.15);
  ctx.lineTo(x - size * 0.48, y + size * 0.05);
  ctx.moveTo(x + size * 0.405, y - size * 0.02);
  ctx.arc(x + size * 0.36, y - size * 0.02, size * 0.045, 0, Math.PI * 2);
  ctx.rect(x - size * 0.06, y + size * 0.15, size * 0.12, size * 0.05);
}

export default function sonar() {
  const rand = random(31);
  // Which way the guess wanders after each fix: mostly along the way it's going.
  const lean = PINGS.map(() => {
    const a = rand() * Math.PI * 2;
    return [Math.cos(a), Math.sin(a) * 0.45];
  });
  let layout = null;
  function plan(area, narrow) {
    const key = `${area.x} ${area.y} ${area.w} ${area.h} ${narrow}`;
    if (layout?.key === key) return layout;
    const size = Math.min(area.w * (narrow ? 0.34 : 0.17), area.h * 0.42);
    const subX = area.x + area.w * (narrow ? 0.5 : 0.4);
    const subY = area.y + area.h * (narrow ? 0.36 : 0.3);
    const base = area.y + area.h * (narrow ? 0.86 : 0.82);
    const amp = area.h * 0.075;
    const floor = (wx) => {
      const u = wx / area.w;
      return base - amp * (0.55 * Math.sin(u * 7.1 + 0.7) + 0.3 * Math.sin(u * 17.3 + 2.1) + 0.15 * Math.sin(u * 41 + 0.3));
    };
    const speed = area.w * 0.085; // pixels a second
    const sensor = subY + size * 0.2;
    // Where a beam from world x meets the floor.
    const reach = (x0, b) => {
      let wx = x0;
      for (let k = 0; k < 4; k++) wx = x0 + Math.tan(b) * (floor(wx) - sensor);
      return wx;
    };
    const hits = PINGS.map((p) => BEAMS.map((b) => reach(p * speed, b)));
    layout = { key, size, subX, subY, floor, speed, sensor, reach, hits, drift: size * 0.5 }; // a second without a fix puts the guess half a hull length off
    return layout;
  }

  return {
    count: (t) => rate(t * T) / 10,
    draw(ctx, { w, h, area, narrow, ink, accent, ground }, t) {
      const L = plan(area, narrow);
      const s = t * T;
      const X = s * L.speed; // how far the sub has come
      const screen = (wx) => L.subX + wx - X;
      const y = L.subY + Math.sin(s * 1.7) * L.size * 0.02;

      // The floor, scrolling past.
      const contour = [];
      for (let x = -12; x <= w + 12; x += 6) contour.push([x, L.floor(x - L.subX + X)]);
      ctx.beginPath();
      contour.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.lineTo(w + 12, h + 12);
      ctx.lineTo(-12, h + 12);
      ctx.globalAlpha = 0.05;
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.beginPath();
      contour.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // The four beams, brightest just after a ping.
      let last = -1;
      while (last + 1 < PINGS.length && PINGS[last + 1] <= s) last += 1;
      const flash = last < 0 ? 0 : Math.exp(-(s - PINGS[last]) / 0.12);
      const shown = seg(t, 0, 0.06);
      ctx.lineWidth = 1;
      for (const b of BEAMS) {
        const wx = L.reach(X, b);
        ctx.globalAlpha = shown * (0.13 + 0.3 * flash);
        ctx.beginPath();
        ctx.moveTo(L.subX, L.sensor);
        ctx.lineTo(screen(wx), L.floor(wx));
        ctx.stroke();
      }

      // Pings on their way down, and the echoes they leave on the floor.
      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (let k = 0; k <= last; k++) {
        const age = s - PINGS[k];
        BEAMS.forEach((b, n) => {
          const wx = L.hits[k][n];
          const hx = screen(wx);
          if (hx < -10 || hx > w + 10) return;
          const hy = L.floor(wx);
          if (age < TRAVEL) {
            const ox = screen(PINGS[k] * L.speed);
            const f = age / TRAVEL;
            const ax = lerp(ox, hx, f);
            const ay = lerp(L.sensor, hy, f);
            const back = 12 / Math.hypot(hx - ox, hy - L.sensor);
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(lerp(ox, hx, Math.max(0, f - back)), lerp(L.sensor, hy, Math.max(0, f - back)));
            ctx.stroke();
            return;
          }
          ctx.globalAlpha = lerp(0.28, 1, Math.exp(-(age - TRAVEL) / 0.8));
          ctx.beginPath();
          ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Where it thinks it is: it wanders off between fixes and snaps back at each one.
      const fix = lastFix(s);
      const since = s - (fix < 0 ? 0 : PINGS[fix] + TRAVEL);
      const [dx, dy] = lean[Math.max(0, fix) % lean.length];
      const gx = L.subX + dx * since * L.drift;
      const gy = y + dy * since * L.drift;
      ctx.globalAlpha = shown * 0.95;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      hull(ctx, gx, gy, L.size);
      ctx.stroke();
      ctx.setLineDash([]);
      // Where it is.
      ctx.globalAlpha = 1;
      ctx.fillStyle = ground;
      ctx.strokeStyle = ink;
      hull(ctx, L.subX, y, L.size);
      ctx.fill();
      ctx.stroke();

      // Two words of explanation while the guess is still far enough off to see.
      const words = seg(t, 0.06, 0.16) * (1 - seg(t, 0.5, 0.6));
      if (words > 0) {
        const size = narrow ? 14 : 17;
        ctx.font = serif(size);
        ctx.textAlign = 'center';
        ctx.globalAlpha = words;
        ctx.fillStyle = ink;
        ctx.fillText('where it is', L.subX, y - L.size * 0.27 - size * 0.9);
        ctx.fillStyle = accent;
        ctx.fillText('where it thinks it is', gx, gy + L.size * 0.2 + size * 2.1);
        ctx.textAlign = 'left';
      }
      ctx.globalAlpha = 1;

      const fade = ctx.createLinearGradient(0, area.y + area.h - 20, 0, area.y + area.h + 40);
      fade.addColorStop(0, `${ground}00`);
      fade.addColorStop(1, ground);
      ctx.fillStyle = fade;
      ctx.fillRect(0, area.y + area.h - 20, w, h);

      // The page's line arrives and leaves as the sea floor.
      if (t === 0 || t === 1) return { points: contour, width: 1.5, color: ink, alpha: 0.55 };
      return undefined;
    },
  };
}
