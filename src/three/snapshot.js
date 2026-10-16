/* Captures what the visitor sees right now, for the monitor's first frame.

   A small DOM → SVG foreignObject serializer rather than html-to-image: that
   library shrinks every font size by up to a pixel and drops the styling of
   inline SVG children, both of which show during the crossfade. Here each
   visible element keeps its exact computed style (minus browser defaults).

   Fixed and sticky layers can't be reproduced by capturing the whole page
   (nothing scrolls inside the clone), so the viewport is rebuilt in paint
   order instead: background, glow, a fresh frame of the particle cloud,
   every visible content block at its live position, then the nav. */
import { stage } from '../site/stage';

const INHERITED = new Set([
  'color', 'cursor', 'direction', 'font', 'font-family', 'font-feature-settings', 'font-kerning', 'font-optical-sizing',
  'font-size', 'font-stretch', 'font-style', 'font-variant', 'font-variant-ligatures', 'font-variant-numeric',
  'font-variation-settings', 'font-weight', 'letter-spacing', 'line-height', 'list-style', 'list-style-type',
  'list-style-position', 'quotes', 'tab-size', 'text-align', 'text-indent', 'text-rendering', 'text-shadow',
  'text-transform', 'visibility', 'white-space', 'word-break', 'word-spacing', 'overflow-wrap', 'hyphens',
  '-webkit-font-smoothing', '-webkit-text-fill-color', '-webkit-text-stroke-color', 'fill', 'fill-opacity',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'stroke-dashoffset', 'text-anchor', 'dominant-baseline', 'paint-order', 'color-scheme',
]);

const dataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

/* ─── Fonts ──────────────────────────────────────────────────────────────── */
// Google Fonts' stylesheet is cross-origin, so it's fetched (CORS allows it)
// rather than read from document.styleSheets; only the latin subsets are kept.
async function buildFontCSS() {
  const links = [...document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com"]')];
  const sheets = await Promise.all(links.map(async (link) => {
    const css = await (await fetch(link.href)).text();
    const faces = (css.match(/\/\*\s*[\w-]+\s*\*\/\s*@font-face\s*{[^}]*}/g) || []).filter((face) => /\/\*\s*latin(-ext)?\s*\*\//.test(face));
    return Promise.all(faces.map(async (face) => {
      let out = face;
      for (const [, , url] of face.matchAll(/url\((['"]?)([^'")]+)\1\)/g)) {
        const blob = await (await fetch(new URL(url, link.href))).blob();
        out = out.replace(url, await dataUrl(blob));
      }
      return out;
    }));
  }));
  return sheets.flat().join('\n');
}

let fontCSS = null;
export function warmFonts() {
  fontCSS ||= buildFontCSS().catch(() => '');
  return fontCSS;
}

/* ─── Default styles, per tag, from a stylesheet-free document ──────────── */
let sandbox = null;
const defaults = new Map();
function defaultStyle(el) {
  const key = el.namespaceURI === 'http://www.w3.org/2000/svg' ? `svg:${el.localName}` : el.localName;
  if (defaults.has(key)) return defaults.get(key);
  if (!sandbox) {
    sandbox = document.createElement('iframe');
    sandbox.setAttribute('aria-hidden', 'true');
    sandbox.tabIndex = -1;
    Object.assign(sandbox.style, { position: 'fixed', width: '0', height: '0', border: '0', visibility: 'hidden', pointerEvents: 'none' });
    document.body.appendChild(sandbox);
  }
  const doc = sandbox.contentDocument;
  const probe = key.startsWith('svg:')
    ? doc.body.appendChild(doc.createElementNS('http://www.w3.org/2000/svg', 'svg')).appendChild(doc.createElementNS('http://www.w3.org/2000/svg', el.localName))
    : doc.body.appendChild(doc.createElement(el.localName));
  const cs = sandbox.contentWindow.getComputedStyle(probe);
  const values = {};
  for (let i = 0; i < cs.length; i++) values[cs[i]] = cs.getPropertyValue(cs[i]);
  defaults.set(key, values);
  (key.startsWith('svg:') ? probe.parentNode : probe).remove();
  return values;
}

function styleText(cs, base) {
  let text = '';
  for (let i = 0; i < cs.length; i++) {
    const name = cs[i];
    const value = cs.getPropertyValue(name);
    if (INHERITED.has(name) || value !== base[name]) text += `${name}:${value};`;
  }
  return text;
}

/* ─── Clone with inlined styles ─────────────────────────────────────────── */
const images = new Map();
async function inlineImage(src) {
  if (!src || src.startsWith('data:')) return src;
  if (!images.has(src)) images.set(src, fetch(src).then((r) => r.blob()).then(dataUrl).catch(() => ''));
  return images.get(src);
}

async function cloneTree(src, ctx, root = false) {
  if (src.nodeType === Node.TEXT_NODE) return document.createTextNode(src.data);
  if (src.nodeType !== Node.ELEMENT_NODE) return null;
  if (src.hasAttribute('data-desk-skip') || src.classList.contains('sr-only')) return null;
  const cs = getComputedStyle(src);
  if (cs.display === 'none') return null;

  let clone;
  if (src instanceof HTMLCanvasElement) {
    clone = document.createElement('img');
    try { clone.src = src.toDataURL(); } catch { clone.src = ''; }
  } else {
    clone = src.cloneNode(false);
    if (src instanceof HTMLImageElement) {
      clone.removeAttribute('srcset');
      clone.removeAttribute('loading');
      clone.src = await inlineImage(src.currentSrc || src.src);
    }
  }
  let text = styleText(cs, defaultStyle(src));
  const bg = cs.getPropertyValue('background-image');
  if (bg && bg.includes('url(') && !bg.includes('url("data:')) {
    const urls = [...bg.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
    let inlined = bg;
    for (const url of urls) inlined = inlined.replace(url, await inlineImage(url));
    text += `background-image:${inlined};`;
  }
  if (root) text += 'position:relative;inset:auto;margin:0;transform:none;translate:none;scale:none;';
  clone.setAttribute('style', text);

  for (const pseudo of ['::before', '::after']) {
    const ps = getComputedStyle(src, pseudo);
    const content = ps.getPropertyValue('content');
    if (!content || content === 'none' || content === 'normal') continue;
    const cls = `dk-${ctx.uid++}`;
    clone.setAttribute('class', `${clone.getAttribute('class') || ''} ${cls}`.trim());
    ctx.rules.push(`.${cls}${pseudo}{${styleText(ps, {})}}`);
  }

  if (!(src instanceof HTMLCanvasElement)) {
    for (const child of src.childNodes) {
      const c = await cloneTree(child, ctx);
      if (c) clone.appendChild(c);
    }
  }
  return clone;
}

async function render(el, rect, pixelRatio, fonts) {
  const ctx = { uid: 0, rules: [] };
  const clone = await cloneTree(el, ctx, true);
  if (!clone) return null;
  clone.style.width = `${rect.width}px`;
  clone.style.height = `${rect.height}px`;
  const html = new XMLSerializer().serializeToString(clone);
  const css = `${fonts}\n${ctx.rules.join('\n')}`.replace(/]]>/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rect.width}" height="${rect.height}"><foreignObject x="0" y="0" width="100%" height="100%"><style><![CDATA[${css}]]></style>${html}</foreignObject></svg>`;
  const img = new Image();
  img.decoding = 'sync';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  return img;
}

/* ─── Viewport ──────────────────────────────────────────────────────────── */
function visibleRect(el, vw, vh) {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return null;
  return r;
}

/* Blocks to paint, in DOM order. An element that contains a sticky child is
   split into its children, so the sticky part is drawn where it sits now. */
function collectBlocks(root, vw, vh) {
  const stuck = [...root.querySelectorAll('*')].filter((n) => getComputedStyle(n).position === 'sticky');
  const blocks = [];
  const visit = (el) => {
    if (el.hasAttribute('data-desk-skip') || el.classList.contains('sr-only')) return;
    const rect = visibleRect(el, vw, vh);
    if (!rect) return;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return;
    if (stuck.some((s) => s !== el && el.contains(s))) {
      for (const child of el.children) visit(child);
      return;
    }
    blocks.push({ el, rect });
  };
  for (const child of root.children) visit(child);
  return blocks;
}

function drawGlow(ctx, vw, vh, accent) {
  // Mirrors .stage-glow: radial-gradient(50% 50% at 75% 35%, accent 5%, transparent 70%).
  ctx.save();
  ctx.translate(vw * 0.75, vh * 0.35);
  ctx.scale(vw * 0.5, vh * 0.5);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  ctx.globalAlpha = 0.05;
  g.addColorStop(0, accent);
  g.addColorStop(0.7, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();
}

export async function captureViewport() {
  const html = document.documentElement;
  const vw = html.clientWidth;
  const vh = window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const out = document.createElement('canvas');
  out.width = Math.round(vw * pixelRatio);
  out.height = Math.round(vh * pixelRatio);
  const ctx = out.getContext('2d');
  ctx.scale(pixelRatio, pixelRatio);

  // Settle hover transitions instantly so every element is read in its final state.
  html.classList.add('desk-capturing');
  try {
    const css = getComputedStyle(html);
    ctx.fillStyle = css.getPropertyValue('--bg').trim() || getComputedStyle(document.body).backgroundColor;
    ctx.fillRect(0, 0, vw, vh);
    drawGlow(ctx, vw, vh, css.getPropertyValue('--accent').trim() || '#888');

    // Read the WebGL frame in the same task it's drawn.
    const particles = stage.capture?.();
    if (particles) ctx.drawImage(particles, 0, 0, vw, vh);

    const fonts = await warmFonts();
    const layers = [];
    const main = document.querySelector('.site-main');
    if (main) layers.push(...collectBlocks(main, vw, vh));
    const nav = document.querySelector('header.nav');
    const navRect = nav && visibleRect(nav, vw, vh);
    if (navRect) layers.push({ el: nav, rect: navRect });
    const drawn = await Promise.all(layers.map(({ el, rect }) => render(el, rect, pixelRatio, fonts)));
    drawn.forEach((img, i) => {
      if (!img) return;
      const { rect } = layers[i];
      ctx.drawImage(img, rect.left, rect.top, rect.width, rect.height);
    });
  } finally {
    html.classList.remove('desk-capturing');
  }
  ctx.getImageData(0, 0, 1, 1); // throws if the canvas got tainted, so the fallback takes over
  return { image: out, width: vw, height: vh, pixelRatio };
}

/* A stand-in for when capture fails or takes too long. */
export function fallbackSnapshot() {
  const dark = document.documentElement.dataset.themeMode !== 'light';
  const src = dark ? '/3d/site-snapshot.webp' : '/3d/site-snapshot-light.webp';
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight, pixelRatio: 1, fallback: true });
    img.onerror = reject;
    img.src = src;
  });
}

export async function snapshot(timeout = 3500) {
  try {
    return await Promise.race([
      captureViewport(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('snapshot timed out')), timeout)),
    ]);
  } catch {
    return fallbackSnapshot().catch(() => null);
  }
}
