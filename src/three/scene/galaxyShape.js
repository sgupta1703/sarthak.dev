/* The spiral-galaxy point cloud behind the desk's window. Lifted from the old
   2D particle shapes so the desk doesn't depend on the page's code. */

const TAU = Math.PI * 2;

function rgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

class Builder {
  constructor() { this.p = []; this.c = []; this.f = []; this.m = []; }
  add(x, y, z, c, flow = -1, part = 0) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); this.f.push(flow); this.m.push(part); }
  get size() { return this.p.length / 3; }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Resample to exactly `count`, in random order.
function finalize(b, count, meta) {
  const src = b.size;
  let pick;
  if (src >= count) pick = shuffle(Array.from({ length: src }, (_, i) => i)).slice(0, count);
  else pick = shuffle(Array.from({ length: count }, (_, i) => (i < src ? i : Math.floor(Math.random() * src))));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const flow = new Float32Array(count);
  const parts = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    flow[i] = b.f[pick[i]];
    parts[i] = b.m[pick[i]];
    const s = pick[i] * 3;
    // duplicates get a hair of jitter so they don't stack exactly
    const j = i >= src ? 0.012 : 0;
    positions[i * 3] = b.p[s] + (Math.random() - 0.5) * j;
    positions[i * 3 + 1] = b.p[s + 1] + (Math.random() - 0.5) * j;
    positions[i * 3 + 2] = b.p[s + 2] + (Math.random() - 0.5) * j;
    colors[i * 3] = b.c[s];
    colors[i * 3 + 1] = b.c[s + 1];
    colors[i * 3 + 2] = b.c[s + 2];
  }
  return { positions, colors, flow, parts, motion: 0, spin: 0, sway: 0.55, tilt: 0, ripple: 0, opacity: 1, ...meta };
}

export function galaxyShape({ count }) {
  const b = new Builder();
  const core = rgb('#b7c2ac');
  const armA = rgb('#7c8d72');
  const armB = rgb('#a1ac96');
  const star = rgb('#c1c8b9');
  const arms = Math.round(count * 0.78);
  const center = Math.round(count * 0.14);
  // Four winding arms with narrow dust lanes, plus a soft, uncrowded core.
  for (let i = 0; i < arms; i++) {
    const arm = i % 4;
    const r = 0.7 + Math.pow(Math.random(), 0.72) * 6;
    const angle = arm * Math.PI / 2 + Math.log(r + 0.5) * 2.3 + gauss() * 0.22;
    const radius = r + gauss() * 0.16;
    const color = mixRgb(core, arm % 2 ? armA : armB, Math.min(1, r / 3));
    b.add(Math.cos(angle) * radius, gauss() * 0.12, Math.sin(angle) * radius, color);
  }
  for (let i = 0; i < center; i++) {
    const angle = Math.random() * TAU;
    const radius = Math.sqrt(Math.random()) * 1.05;
    b.add(Math.cos(angle) * radius, gauss() * 0.16, Math.sin(angle) * radius, core);
  }
  for (let i = 0; i < count - arms - center; i++) {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * 7.2;
    b.add(Math.cos(a) * r, gauss() * 0.22, Math.sin(a) * r, star);
  }
  return finalize(b, count, { kind: 'ambient', size: 14.4, spin: 0.22, tilt: 1.08, opacity: 0.4, animated: true });
}
