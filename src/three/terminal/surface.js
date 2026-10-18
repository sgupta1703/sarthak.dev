import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

/* Draws the terminal into an offscreen 2D canvas that the monitor uses as a
   texture. Keep glyphs crisp while their brightness lights the room.
   Lines are arrays of segments { t: text, c: color key }; wrapping happens at
   draw time, so the same history reflows when the column count changes. */

export const PALETTE = {
  bg: '#05080c',
  fg: '#c6d3df',
  dim: '#8b9dad',
  accent: '#9bc8e8',
  green: '#8fe3a8',
  yellow: '#f0d08a',
  red: '#ff8d8d',
  cyan: '#7fd3ff',
  magenta: '#d6a8ef',
  white: '#f2f6fa',
};

const FONT_FAMILY = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
// The canvas is about twice the monitor's projected desktop width. Size type
// for that display size, rather than fitting a desktop terminal into a texture.
const FONT_SIZE = 32;
const FONT_WEIGHT = 500;

export class TerminalSurface {
  constructor({ width = 1536, height = 864 } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    // Mipmap blending softened already-small text and rebuilt a full mip chain
    // on each keystroke. Bilinear sampling keeps the focused panel legible.
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = 8;
    this.fontSize = FONT_SIZE;
    this.padX = 40;
    this.padY = 34;
    this.dirty = true;
    this.luminance = 0.08;
    this.setScale(1);
    this.background = this.paintBackground();
    Promise.all([
      document.fonts?.load(`${FONT_WEIGHT} ${this.fontSize}px "Geist Mono"`),
      document.fonts?.load(`600 ${this.fontSize}px "Geist Mono"`),
    ]).then(() => { this.measure(); this.dirty = true; }).catch(() => {});
  }

  /* Larger type for narrow screens (phones in portrait). */
  setScale(scale) {
    this.fontSize = Math.round(FONT_SIZE * scale);
    this.lineHeight = Math.round(this.fontSize * 1.36);
    this.measure();
    this.dirty = true;
  }

  measure() {
    const { ctx } = this;
    ctx.font = `${FONT_WEIGHT} ${this.fontSize}px ${FONT_FAMILY}`;
    this.charW = ctx.measureText('M').width;
    this.cols = Math.max(20, Math.floor((this.canvas.width - this.padX * 2) / this.charW));
    this.rows = Math.max(6, Math.floor((this.canvas.height - this.padY * 2) / this.lineHeight));
  }

  paintBackground() {
    const bg = document.createElement('canvas');
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const c = bg.getContext('2d');
    c.fillStyle = PALETTE.bg;
    c.fillRect(0, 0, bg.width, bg.height);
    // A faint phosphor bloom in the middle and darker corners.
    const glow = c.createRadialGradient(bg.width / 2, bg.height / 2, 0, bg.width / 2, bg.height / 2, bg.width * 0.65);
    glow.addColorStop(0, 'rgba(70, 120, 150, 0.10)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
    c.fillStyle = glow;
    c.fillRect(0, 0, bg.width, bg.height);
    return bg;
  }

  /* Wrap one logical line into rows of at most `cols` characters, keeping
     words together where possible. Returns arrays of segments. */
  wrap(line, cols) {
    const rows = [];
    let row = [];
    let used = 0;
    const push = () => { rows.push(row); row = []; used = 0; };
    for (const seg of line) {
      const tokens = seg.t.split(/(\s+)/);
      for (const token of tokens) {
        if (!token) continue;
        let text = token;
        if (used + text.length > cols && used > 0 && !/^\s+$/.test(text) && text.length <= cols) push();
        while (text.length) {
          if (used === 0 && /^\s+$/.test(text) && rows.length && row.length === 0) break;
          const room = cols - used;
          const piece = text.slice(0, room);
          row.push({ ...seg, t: piece });
          used += piece.length;
          text = text.slice(piece.length);
          if (used >= cols) push();
        }
      }
    }
    if (row.length || !rows.length) rows.push(row);
    return rows;
  }

  /* state: { lines, input, cursor, prompt, cursorOn, scroll, hideInput, overlay } */
  draw(state) {
    const { ctx, canvas } = this;
    ctx.drawImage(this.background, 0, 0);
    ctx.font = `${FONT_WEIGHT} ${this.fontSize}px ${FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    ctx.shadowBlur = 0;

    const rows = [];
    for (const line of state.lines) rows.push(...this.wrap(line, this.cols));
    let cursorRow = -1;
    let cursorCol = 0;
    if (!state.hideInput) {
      const prompt = state.prompt || [];
      const promptLen = prompt.reduce((n, s) => n + s.t.length, 0);
      const inputRows = this.wrap([...prompt, { t: state.input || '', c: 'white' }], this.cols);
      const at = promptLen + (state.cursor ?? (state.input || '').length);
      cursorRow = rows.length + Math.floor(at / this.cols);
      cursorCol = at % this.cols;
      rows.push(...inputRows);
      if (cursorRow >= rows.length) rows.push([]);
    }

    const visible = this.rows;
    const maxScroll = Math.max(0, rows.length - visible);
    const scroll = Math.min(state.scroll || 0, maxScroll);
    const first = Math.max(0, rows.length - visible - scroll);
    let lit = 0;
    for (let r = 0; r < visible; r++) {
      const row = rows[first + r];
      if (!row) break;
      let x = this.padX;
      const y = this.padY + r * this.lineHeight;
      for (const seg of row) {
        const color = PALETTE[seg.c] || seg.c || PALETTE.fg;
        ctx.fillStyle = color;
        if (seg.b) ctx.font = `600 ${this.fontSize}px ${FONT_FAMILY}`;
        ctx.fillText(seg.t, x, y);
        if (seg.b) ctx.font = `${FONT_WEIGHT} ${this.fontSize}px ${FONT_FAMILY}`;
        x += seg.t.length * this.charW;
        lit += seg.t.replace(/\s/g, '').length;
      }
    }
    ctx.shadowBlur = 0;

    const cursorScreenRow = cursorRow - first;
    if (state.cursorOn && cursorRow >= 0 && cursorScreenRow >= 0 && cursorScreenRow < visible) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillRect(this.padX + cursorCol * this.charW, this.padY + cursorScreenRow * this.lineHeight + 2, this.charW, this.lineHeight - 6);
    }
    if (state.overlay) state.overlay(ctx, this);

    // Rough panel brightness for the monitor's light: lit glyph area over the screen.
    const fill = (lit * this.charW * this.fontSize * 0.45) / (canvas.width * canvas.height);
    this.luminance = 0.06 + Math.min(0.25, fill * 2.2);
    this.texture.needsUpdate = true;
    this.dirty = false;
    return { rows: rows.length, maxScroll };
  }

  dispose() {
    this.texture.dispose();
  }
}
