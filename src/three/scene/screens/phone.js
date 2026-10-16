/* Lock screen: the visitor's local time over a dim wallpaper. The wake demo
   (phase 4) draws into the same canvas through desk.phoneScreen. */
export function drawLockScreen(ctx, w, h, now = new Date()) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#16233a');
  g.addColorStop(0.55, '#0b1220');
  g.addColorStop(1, '#2a1830');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'center';
  ctx.font = '300 112px Geist, sans-serif';
  ctx.fillText(now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''), w / 2, h * 0.27);
  ctx.font = '500 26px Geist, sans-serif';
  ctx.fillText(now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), w / 2, h * 0.12);
  ctx.textAlign = 'left';
}
