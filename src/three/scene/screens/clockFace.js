import { CanvasTexture, SRGBColorSpace } from 'three';

/* A clock dial: minute ticks, heavier hour ticks and numerals. Shared by the
   wall clock and the desk clock under the monitor. */
export function clockFace() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const paint = () => {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e9e5dc';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    for (let i = 0; i < 60; i++) {
      ctx.save();
      ctx.rotate((i / 60) * Math.PI * 2);
      ctx.fillStyle = '#25262b';
      if (i % 5 === 0) ctx.fillRect(-4, -236, 8, 34); else ctx.fillRect(-1.5, -236, 3, 14);
      ctx.restore();
    }
    ctx.fillStyle = '#25262b';
    ctx.font = '600 44px Geist, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      ctx.fillText(String(h), Math.sin(a) * 165, -Math.cos(a) * 165);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  paint();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  document.fonts?.ready.then(() => { paint(); tex.needsUpdate = true; });
  return tex;
}
