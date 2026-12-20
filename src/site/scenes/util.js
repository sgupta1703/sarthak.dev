/* Shared by the home page's scenes. Everything here is plain arithmetic. */
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (x) => x * x * (3 - 2 * x);
/* How far `t` is through the stretch from a to b, eased at both ends. */
export const seg = (t, a, b) => smooth(clamp((t - a) / (b - a)));
export const serif = (size, italic = false) => `${italic ? 'italic ' : ''}400 ${size}px "Libre Caslon Text", "Times New Roman", serif`;

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gaussian = (rand) => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand());

/* Draw the first `part` of a cubic curve. */
export function curve(ctx, [x0, y0], [x1, y1], [x2, y2], [x3, y3], part) {
  if (part <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  const n = 36;
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * part;
    const u = 1 - t;
    ctx.lineTo(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
  }
  ctx.stroke();
}
