/* The CSS transform that takes one four-cornered shape to another, as if both were
   the same flat card seen from two places. Corners go round from the top left. */
const times = (a, b) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]));
const undo = (m) => {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
};
/* From the unit square to four corners. */
function square([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx = x0 - x1 + x2 - x3;
  const dy = y0 - y1 + y2 - y3;
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const det = ax * by - bx * ay;
  const g = (dx * by - bx * dy) / det;
  const h = (ax * dy - dx * ay) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function onto(from, to) {
  const m = times(square(to), undo(square(from)));
  const [a, b, c, d, e, f, g, h] = m.map((v) => v / m[8]);
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].map((v) => +v.toFixed(8)).join()})`;
}
