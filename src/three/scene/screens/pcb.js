/* Printed circuit boards, drawn: copper traces, vias, pads and silkscreen.
   Generic, unbranded designs. */

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function drawPcb(canvas, { seed = 7, mask = '#103b2c', labels = [] } = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const r = rng(seed);
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, W, H);
  // Traces: orthogonal runs with 45° doglegs.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(${150 + r() * 40}, ${170 + r() * 30}, ${120 + r() * 30}, ${0.16 + r() * 0.12})`;
    ctx.lineWidth = 2 + r() * 4;
    let x = r() * W;
    let y = r() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      const len = 20 + r() * 120;
      const dir = Math.floor(r() * 8) * (Math.PI / 4);
      x += Math.cos(dir) * len;
      y += Math.sin(dir) * len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#c9a85a';
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pads along the edges.
  ctx.fillStyle = '#d6b465';
  for (let i = 0; i < 18; i++) ctx.fillRect(14 + i * ((W - 40) / 18), H - 22, 10, 14);
  // Silkscreen.
  ctx.fillStyle = 'rgba(240, 240, 232, 0.85)';
  ctx.font = '600 22px "Geist Mono", monospace';
  for (const { text, x, y, size = 22 } of labels) {
    ctx.font = `600 ${size}px "Geist Mono", monospace`;
    ctx.fillText(text, x * W, y * H);
  }
  ctx.strokeStyle = 'rgba(240, 240, 232, 0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);
}
