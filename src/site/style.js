/* ─── The page's look, as data ───────────────────────────────────────────────
   The page renders from a settings object. This module holds the presets,
   the font catalogue, the SG1 code that round-trips any combination, and
   applyStyle(), which writes a settings object onto <html> as CSS variables
   and data attributes. The 3D desk reads --bg, --accent, --font-mono and the
   rest from there too, so it follows whatever the page is set to.

   To make a Style Lab combination permanent: open /#lab, copy its code,
   paste it into DEFAULT_CODE below, and make sure the fonts it names are in
   index.html's Google Fonts links (the lab loads them on demand; the live
   page should not wait for JavaScript to ask for them). */

export const FONTS = {
  inter: { label: 'Inter', stack: '"Inter", system-ui, sans-serif', group: 'Sans', gf: 'Inter:wght@300..800' },
  'instrument-sans': { label: 'Instrument Sans', stack: '"Instrument Sans", system-ui, sans-serif', group: 'Sans', gf: 'Instrument+Sans:wght@400..700' },
  geist: { label: 'Geist', stack: '"Geist", system-ui, sans-serif', group: 'Sans', gf: 'Geist:wght@100..900' },
  'public-sans': { label: 'Public Sans', stack: '"Public Sans", system-ui, sans-serif', group: 'Sans', gf: 'Public+Sans:wght@100..900' },
  hanken: { label: 'Hanken Grotesk', stack: '"Hanken Grotesk", system-ui, sans-serif', group: 'Sans', gf: 'Hanken+Grotesk:wght@100..900' },
  schibsted: { label: 'Schibsted Grotesk', stack: '"Schibsted Grotesk", system-ui, sans-serif', group: 'Sans', gf: 'Schibsted+Grotesk:wght@400..900' },
  figtree: { label: 'Figtree', stack: '"Figtree", system-ui, sans-serif', group: 'Sans', gf: 'Figtree:wght@300..900' },
  'dm-sans': { label: 'DM Sans', stack: '"DM Sans", system-ui, sans-serif', group: 'Sans', gf: 'DM+Sans:opsz,wght@9..40,100..1000' },
  'plex-sans': { label: 'IBM Plex Sans', stack: '"IBM Plex Sans", system-ui, sans-serif', group: 'Sans', gf: 'IBM+Plex+Sans:wght@300;400;500;600;700' },
  'work-sans': { label: 'Work Sans', stack: '"Work Sans", system-ui, sans-serif', group: 'Sans', gf: 'Work+Sans:wght@100..900' },
  manrope: { label: 'Manrope', stack: '"Manrope", system-ui, sans-serif', group: 'Sans', gf: 'Manrope:wght@200..800' },
  albert: { label: 'Albert Sans', stack: '"Albert Sans", system-ui, sans-serif', group: 'Sans', gf: 'Albert+Sans:wght@100..900' },
  lato: { label: 'Lato', stack: '"Lato", system-ui, sans-serif', group: 'Sans', gf: 'Lato:wght@400;700' },
  jakarta: { label: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans", system-ui, sans-serif', group: 'Sans', gf: 'Plus+Jakarta+Sans:wght@300..800' },
  'source-serif': { label: 'Source Serif 4', stack: '"Source Serif 4", Georgia, serif', group: 'Serif', gf: 'Source+Serif+4:ital,opsz,wght@0,8..60,200..900;1,8..60,200..900' },
  'eb-garamond': { label: 'EB Garamond', stack: '"EB Garamond", Garamond, Georgia, serif', group: 'Serif', gf: 'EB+Garamond:ital,wght@0,400..800;1,400..800' },
  crimson: { label: 'Crimson Pro', stack: '"Crimson Pro", Georgia, serif', group: 'Serif', gf: 'Crimson+Pro:ital,wght@0,200..900;1,200..900' },
  lora: { label: 'Lora', stack: '"Lora", Georgia, serif', group: 'Serif', gf: 'Lora:ital,wght@0,400..700;1,400..700' },
  baskerville: { label: 'Libre Baskerville', stack: '"Libre Baskerville", Baskerville, Georgia, serif', group: 'Serif', gf: 'Libre+Baskerville:ital,wght@0,400;0,700;1,400' },
  literata: { label: 'Literata', stack: '"Literata", Georgia, serif', group: 'Serif', gf: 'Literata:ital,opsz,wght@0,7..72,200..900;1,7..72,200..900' },
  spectral: { label: 'Spectral', stack: '"Spectral", Georgia, serif', group: 'Serif', gf: 'Spectral:ital,wght@0,300;0,400;0,500;0,600;1,400' },
  cormorant: { label: 'Cormorant Garamond', stack: '"Cormorant Garamond", Garamond, serif', group: 'Serif', gf: 'Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400' },
  fraunces: { label: 'Fraunces', stack: '"Fraunces", Georgia, serif', group: 'Serif', gf: 'Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900' },
  newsreader: { label: 'Newsreader', stack: '"Newsreader", Georgia, serif', group: 'Serif', gf: 'Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600' },
  merriweather: { label: 'Merriweather', stack: '"Merriweather", Georgia, serif', group: 'Serif', gf: 'Merriweather:ital,wght@0,300;0,400;0,700;1,400' },
  'libre-caslon': { label: 'Libre Caslon Text', stack: '"Libre Caslon Text", "Times New Roman", serif', group: 'Serif', gf: 'Libre+Caslon+Text:ital,wght@0,400;0,700;1,400' },
  'jetbrains-mono': { label: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'JetBrains+Mono:wght@100..800' },
  'geist-mono': { label: 'Geist Mono', stack: '"Geist Mono", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'Geist+Mono:wght@100..900' },
  'plex-mono': { label: 'IBM Plex Mono', stack: '"IBM Plex Mono", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'IBM+Plex+Mono:wght@300;400;500;600' },
  'dm-mono': { label: 'DM Mono', stack: '"DM Mono", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'DM+Mono:wght@300;400;500' },
  'fira-code': { label: 'Fira Code', stack: '"Fira Code", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'Fira+Code:wght@300..700' },
  'source-code': { label: 'Source Code Pro', stack: '"Source Code Pro", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'Source+Code+Pro:wght@200..900' },
  'space-mono': { label: 'Space Mono', stack: '"Space Mono", ui-monospace, Menlo, monospace', group: 'Mono', gf: 'Space+Mono:wght@400;700' },
  system: { label: 'System UI', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', group: 'System' },
  helvetica: { label: 'Helvetica / Arial', stack: '"Helvetica Neue", Helvetica, Arial, sans-serif', group: 'System' },
  verdana: { label: 'Verdana', stack: 'Verdana, Geneva, sans-serif', group: 'System' },
  georgia: { label: 'Georgia', stack: 'Georgia, "Times New Roman", serif', group: 'System' },
  palatino: { label: 'Palatino / Iowan', stack: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', group: 'System' },
  times: { label: 'Times', stack: '"Times New Roman", Times, serif', group: 'System' },
  courier: { label: 'Courier', stack: '"Courier New", Courier, monospace', group: 'System' },
};
const fontStack = (key) => (FONTS[key] || FONTS.system).stack;

/* Six directions. Keys:
   fb/fh/fm fonts (body, headings or 'same', mono) · mono: what the mono font is used for
   bs base px · lh line height · nsz/nw name size (× base) and weight
   hst section heading style · hsz/hw/hls heading size, weight, letter-spacing (/100 em)
   esz/ew entry title size and weight
   mw column rem · top page top rem · sg/eg/pg gaps: sections, entries, inside an entry
   dates col|inline|right|off · dw left column rem · nav bar|stack|none · rules dividers
   intro none|line|short|full · detail title|line|para|bullets · bul none|dash|dot|num
   emph bold runs · stack stack line · edu/awd/skl/ftr sections and footer
   bg/tx/mu/ac/ln colors (hex, no #) · ul link style under|accent|both|plain
   cl contact links row|list
   pages 1 splits the site into home, work, projects and more (dates 'below'
   puts the date under the title, mutex.nyc style) · anim 1 turns on page
   transitions and link hover motion */
const withDefaults = (presets) => Object.fromEntries(Object.entries(presets).map(([k, p]) => [k, { ...p, pages: p.pages ?? 0, anim: p.anim ?? 0 }]));
export const PRESETS = withDefaults({
  studio: { p: 'studio', fb: 'geist', fh: 'fraunces', fm: 'geist-mono', mono: 'none', bs: 16, lh: 1.6, nsz: 1.5, nw: 600, hst: 'normal', hsz: 1.375, hw: 500, hls: -1, esz: 1.375, ew: 500, mw: 44, top: 5, sg: 3.25, eg: 1.5, pg: 0.25, dates: 'below', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'line', bul: 'none', emph: 0, stack: 1, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'fbf7ef', tx: '10213a', mu: '55627a', ac: 'c24e10', ln: 'e6decf', ul: 'under', cl: 'row', pages: 1, anim: 1 },
  mutex: { p: 'mutex', fb: 'libre-caslon', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.625, nsz: 1.5, nw: 400, hst: 'normal', hsz: 1.125, hw: 400, hls: -2, esz: 1.125, ew: 400, mw: 42, top: 5, sg: 3, eg: 1.5, pg: 0.25, dates: 'below', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'line', bul: 'none', emph: 0, stack: 1, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '000000', mu: '000000', ac: '000000', ln: 'e5e5e5', ul: 'under', cl: 'row', pages: 1, anim: 1 },
  index: { p: 'index', fb: 'system', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.5, nsz: 1, nw: 700, hst: 'normal', hsz: 1, hw: 700, hls: 0, esz: 1, ew: 400, mw: 40, top: 3, sg: 2, eg: 0.35, pg: 0.1, dates: 'inline', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '000000', mu: '555555', ac: '0000ee', ln: 'dddddd', ul: 'accent', cl: 'row' },
  grotesk: { p: 'grotesk', fb: 'instrument-sans', fh: 'same', fm: 'geist-mono', mono: 'dates', bs: 15, lh: 1.65, nsz: 1.05, nw: 600, hst: 'muted', hsz: 1, hw: 500, hls: 0, esz: 1, ew: 500, mw: 36, top: 5, sg: 3.5, eg: 1.25, pg: 0.25, dates: 'col', dw: 9.5, nav: 'bar', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '171717', mu: '737373', ac: '171717', ln: 'e8e8e8', ul: 'under', cl: 'row' },
  paper: { p: 'paper', fb: 'source-serif', fh: 'same', fm: 'geist-mono', mono: 'labels', bs: 17, lh: 1.55, nsz: 1.15, nw: 500, hst: 'label', hsz: 1, hw: 500, hls: 8, esz: 1.05, ew: 500, mw: 40, top: 4, sg: 4, eg: 1.75, pg: 0.35, dates: 'col', dw: 10.5, nav: 'bar', rules: 1, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 1, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'faf9f5', tx: '141413', mu: '6b6a64', ac: 'c6613f', ln: 'e4e2da', ul: 'under', cl: 'row' },
  terminal: { p: 'terminal', fb: 'jetbrains-mono', fh: 'same', fm: 'jetbrains-mono', mono: 'none', bs: 13.5, lh: 1.7, nsz: 1, nw: 700, hst: 'label', hsz: 1, hw: 700, hls: 8, esz: 1, ew: 700, mw: 46, top: 3, sg: 2.5, eg: 1, pg: 0.2, dates: 'col', dw: 9.5, nav: 'stack', rules: 0, intro: 'line', detail: 'line', bul: 'dash', emph: 0, stack: 1, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '222222', mu: '888888', ac: '0000ee', ln: 'e5e5e5', ul: 'both', cl: 'row' },
  ink: { p: 'ink', fb: 'geist', fh: 'same', fm: 'geist-mono', mono: 'dates', bs: 15, lh: 1.65, nsz: 1.05, nw: 500, hst: 'label', hsz: 1, hw: 500, hls: 8, esz: 1, ew: 500, mw: 38, top: 5, sg: 3.5, eg: 1.5, pg: 0.3, dates: 'right', dw: 7, nav: 'bar', rules: 1, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: '111111', tx: 'e8e6e1', mu: '8c8a84', ac: 'd8b26a', ln: '262626', ul: 'under', cl: 'row' },
  garamond: { p: 'garamond', fb: 'eb-garamond', fh: 'same', fm: 'plex-mono', mono: 'none', bs: 18, lh: 1.5, nsz: 1.3, nw: 500, hst: 'italic', hsz: 1.2, hw: 400, hls: 0, esz: 1.05, ew: 500, mw: 38, top: 5, sg: 3.5, eg: 1.25, pg: 0.2, dates: 'inline', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 0, bg: 'fffdf8', tx: '1b1917', mu: '6e6760', ac: '7a1f1f', ln: 'e6e0d6', ul: 'accent', cl: 'row' },
});
export const PRESET_LABELS = {
  studio: 'Studio (paper, navy and orange)',
  mutex: 'Caslon pages (mutex.nyc)', index: 'Index (plain list)', grotesk: 'Grotesk (quiet sans)', paper: 'Paper (serif, cream)',
  terminal: 'Terminal (mono)', ink: 'Ink (dark)', garamond: 'Garamond (classic serif)',
};
/* Approximations of well-known minimal personal sites, taken from their live
   CSS on 2026-11-04 (fonts, sizes, line heights, column widths, colors) and
   applied to this page's structure. Fonts they self-host are replaced by the
   nearest face in the catalogue. */
export const INSPIRED = withDefaults({
  collison: { p: 'collison', fb: 'helvetica', fh: 'same', fm: 'courier', mono: 'none', bs: 13, lh: 1.4, nsz: 1.35, nw: 600, hst: 'normal', hsz: 1.1, hw: 600, hls: 0, esz: 1, ew: 400, mw: 31, top: 3, sg: 2.25, eg: 0.5, pg: 0.1, dates: 'inline', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '333333', mu: '777777', ac: '0864c7', ln: 'eeeeee', ul: 'accent', cl: 'row' },
  nat: { p: 'nat', fb: 'times', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.4, nsz: 1.6, nw: 700, hst: 'normal', hsz: 1.2, hw: 700, hls: 0, esz: 1, ew: 400, mw: 40, top: 3, sg: 2, eg: 0.6, pg: 0.15, dates: 'inline', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'line', bul: 'dot', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 0, bg: 'ffffff', tx: '000000', mu: '444444', ac: '0000ee', ln: 'dddddd', ul: 'accent', cl: 'row' },
  pg: { p: 'pg', fb: 'verdana', fh: 'same', fm: 'courier', mono: 'none', bs: 13, lh: 1.45, nsz: 1.2, nw: 700, hst: 'normal', hsz: 1, hw: 700, hls: 0, esz: 1, ew: 400, mw: 32, top: 2.5, sg: 2, eg: 0.5, pg: 0.1, dates: 'inline', dw: 7, nav: 'none', rules: 0, intro: 'line', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '000000', mu: '666666', ac: '7777dd', ln: 'dddddd', ul: 'accent', cl: 'row' },
  danluu: { p: 'danluu', fb: 'times', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.25, nsz: 1.5, nw: 700, hst: 'normal', hsz: 1.3, hw: 700, hls: 0, esz: 1, ew: 400, mw: 52, top: 1, sg: 1.5, eg: 0.6, pg: 0.1, dates: 'col', dw: 8.5, nav: 'stack', rules: 0, intro: 'none', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '000000', mu: '000000', ac: '0000ee', ln: 'cccccc', ul: 'accent', cl: 'row' },
  sivers: { p: 'sivers', fb: 'georgia', fh: 'system', fm: 'courier', mono: 'none', bs: 20, lh: 1.6, nsz: 1.3, nw: 700, hst: 'normal', hsz: 1.1, hw: 700, hls: 0, esz: 1, ew: 700, mw: 38, top: 3, sg: 4, eg: 1.5, pg: 0.3, dates: 'inline', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'fff1e5', tx: '000000', mu: '999999', ac: '000099', ln: 'e8d9cc', ul: 'both', cl: 'row' },
  mitul: { p: 'mitul', fb: 'inter', fh: 'same', fm: 'geist-mono', mono: 'none', bs: 14, lh: 1.6, nsz: 1, nw: 500, hst: 'muted', hsz: 1, hw: 500, hls: 0, esz: 1, ew: 500, mw: 30, top: 6, sg: 3, eg: 1, pg: 0.2, dates: 'right', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ecebe7', tx: '1c1c1a', mu: '6f6e6a', ac: 'ed1717', ln: 'dcdbd6', ul: 'under', cl: 'row' },
  leerob: { p: 'leerob', fb: 'palatino', fh: 'system', fm: 'geist-mono', mono: 'none', bs: 16, lh: 1.5, nsz: 1, nw: 600, hst: 'label', hsz: 1, hw: 600, hls: 6, esz: 1, ew: 600, mw: 28, top: 5, sg: 3, eg: 1, pg: 0.2, dates: 'right', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '171717', mu: '737373', ac: '171717', ln: 'e5e5e5', ul: 'under', cl: 'row' },
  karpathy: { p: 'karpathy', fb: 'helvetica', fh: 'same', fm: 'courier', mono: 'none', bs: 15, lh: 1.4, nsz: 1.8, nw: 700, hst: 'normal', hsz: 1.5, hw: 700, hls: 0, esz: 1, ew: 700, mw: 50, top: 3, sg: 3, eg: 1, pg: 0.2, dates: 'col', dw: 9, nav: 'none', rules: 1, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 0, bg: 'ffffff', tx: '333333', mu: '999999', ac: '009900', ln: 'eeeeee', ul: 'accent', cl: 'row' },
  amasad: { p: 'amasad', fb: 'lato', fh: 'same', fm: 'courier', mono: 'none', bs: 18, lh: 1.6, nsz: 1.4, nw: 700, hst: 'normal', hsz: 1.2, hw: 700, hls: 0, esz: 1, ew: 400, mw: 40, top: 3, sg: 2.5, eg: 0.6, pg: 0.15, dates: 'inline', dw: 7, nav: 'stack', rules: 0, intro: 'line', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '000000', mu: '807f7f', ac: '4183c4', ln: 'e5e5e5', ul: 'accent', cl: 'row' },
  allan: { p: 'allan', fb: 'geist', fh: 'same', fm: 'geist-mono', mono: 'dates', bs: 14, lh: 1.65, nsz: 1, nw: 500, hst: 'muted', hsz: 1, hw: 500, hls: 0, esz: 1, ew: 500, mw: 26, top: 6, sg: 3, eg: 1, pg: 0.2, dates: 'right', dw: 7, nav: 'none', rules: 0, intro: 'short', detail: 'title', bul: 'none', emph: 0, stack: 0, edu: 0, awd: 0, skl: 0, ftr: 0, bg: '000000', tx: 'ffffff', mu: '8a8a8a', ac: 'ffffff', ln: '222222', ul: 'under', cl: 'row' },
  kamran: { p: 'kamran', fb: 'geist', fh: 'newsreader', fm: 'geist-mono', mono: 'none', bs: 15, lh: 1.55, nsz: 1.5, nw: 500, hst: 'normal', hsz: 1.3, hw: 500, hls: -1, esz: 1, ew: 500, mw: 42, top: 5, sg: 3.5, eg: 1.25, pg: 0.25, dates: 'right', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '171717', mu: '737373', ac: '171717', ln: 'e5e5e5', ul: 'under', cl: 'row' },
  overreacted: { p: 'overreacted', fb: 'merriweather', fh: 'figtree', fm: 'courier', mono: 'none', bs: 16, lh: 1.75, nsz: 1.6, nw: 800, hst: 'normal', hsz: 1.25, hw: 800, hls: -1, esz: 1.05, ew: 700, mw: 42, top: 3, sg: 3.5, eg: 1.5, pg: 0.3, dates: 'inline', dw: 7, nav: 'stack', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 0, bg: 'ffffff', tx: '222222', mu: '777777', ac: 'd23669', ln: 'eeeeee', ul: 'accent', cl: 'row' },
  samaltman: { p: 'samaltman', fb: 'helvetica', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.5, nsz: 1.5, nw: 700, hst: 'normal', hsz: 1.2, hw: 700, hls: 0, esz: 1, ew: 700, mw: 31, top: 4, sg: 3, eg: 1, pg: 0.2, dates: 'inline', dw: 7, nav: 'stack', rules: 1, intro: 'line', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 0, ftr: 0, bg: 'ffffff', tx: '333333', mu: '999999', ac: '333333', ln: 'eeeeee', ul: 'under', cl: 'row' },
  jxnblk: { p: 'jxnblk', fb: 'jakarta', fh: 'same', fm: 'courier', mono: 'none', bs: 16, lh: 1.5, nsz: 2.2, nw: 700, hst: 'normal', hsz: 1.25, hw: 700, hls: -2, esz: 1, ew: 700, mw: 44, top: 4, sg: 4, eg: 1.25, pg: 0.25, dates: 'right', dw: 7, nav: 'bar', rules: 0, intro: 'short', detail: 'line', bul: 'none', emph: 0, stack: 0, edu: 1, awd: 1, skl: 1, ftr: 1, bg: 'ffffff', tx: '000000', mu: '666666', ac: '000000', ln: 'e5e5e5', ul: 'under', cl: 'row' },
});
export const INSPIRED_LABELS = {
  collison: 'patrickcollison.com', nat: 'nat.org', pg: 'paulgraham.com', danluu: 'danluu.com', sivers: 'sive.rs',
  mitul: 'mitul.ca', leerob: 'leerob.com', karpathy: 'karpathy.ai', amasad: 'amasad.me', allan: 'allan.bio',
  kamran: 'kamran.fyi', overreacted: 'overreacted.io', samaltman: 'blog.samaltman.com', jxnblk: 'jxnblk.com',
};
export const ALL_PRESETS = { ...PRESETS, ...INSPIRED };
export const KEYS = Object.keys(PRESETS.grotesk);
const NUMERIC = new Set(['bs', 'lh', 'nsz', 'nw', 'hsz', 'hw', 'hls', 'esz', 'ew', 'mw', 'top', 'sg', 'eg', 'pg', 'dw', 'rules', 'emph', 'stack', 'edu', 'awd', 'skl', 'ftr', 'pages', 'anim']);

/* SG1:key=value;… with every key, so a code reads back on its own. */
export const encode = (s) => `SG1:${KEYS.map((k) => `${k}=${s[k]}`).join(';')}`;
export function decode(text) {
  const m = String(text).trim().match(/SG1:(\S+)/);
  if (!m) return null;
  const out = { ...PRESETS.grotesk };
  let seen = 0;
  for (const pair of m[1].split(';')) {
    const i = pair.indexOf('=');
    if (i < 0) continue;
    const k = pair.slice(0, i);
    const v = pair.slice(i + 1);
    if (!KEYS.includes(k)) continue;
    out[k] = NUMERIC.has(k) ? Number(v) : v;
    seen++;
  }
  return seen ? out : null;
}

/* The live look. Paste a Style Lab code here to change it.
   Chosen 2026-12-23 with the film: one complementary pair, blue and orange.
   Navy ink on warm paper here; whole walls of sky blue and orange in the film,
   whose colors are in src/site/film/film.css and film/*.py. The mono font stays Geist Mono
   because the 3D desk's terminal reads --font-mono too. */
export const DEFAULT_CODE = 'SG1:p=studio;fb=geist;fh=fraunces;fm=geist-mono;mono=none;bs=16;lh=1.6;nsz=1.5;nw=600;hst=normal;hsz=1.375;hw=500;hls=-1;esz=1.375;ew=500;mw=44;top=5;sg=3.25;eg=1.5;pg=0.25;dates=below;dw=7;nav=none;rules=0;intro=line;detail=line;bul=none;emph=0;stack=1;edu=1;awd=1;skl=1;ftr=1;bg=fbf7ef;tx=10213a;mu=55627a;ac=c24e10;ln=e6decf;ul=under;cl=row;pages=1;anim=1';
export const DEFAULT = decode(DEFAULT_CODE) || PRESETS.grotesk;

/* Google Fonts, one stylesheet per family, added only when a family is first
   needed and not already linked from index.html. */
const requested = new Set();
export function ensureFonts(keys) {
  if (typeof document === 'undefined') return;
  for (const key of keys) {
    const font = FONTS[key];
    if (!font?.gf || requested.has(key)) continue;
    requested.add(key);
    const family = font.gf.split(':')[0];
    const linked = [...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href.includes(`family=${family}`));
    if (linked) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${font.gf}&display=swap`;
    document.head.append(link);
  }
}

function luminance(hex) {
  const n = parseInt(hex, 16);
  const [r, g, b] = [16, 8, 0].map((shift) => {
    const v = ((n >> shift) & 255) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const fontKeys = (s) => [s.fb, s.fh, s.fm].filter((k) => k && k !== 'same');

/* The settings as CSS variables (everything continuous) and data attributes
   (everything that changes structure), for the page's root element. */
export function styleProps(s) {
  const body = s.mono === 'all' ? fontStack(s.fm) : fontStack(s.fb);
  const display = s.mono === 'all' ? fontStack(s.fm) : s.fh === 'same' ? body : fontStack(s.fh);
  const vars = {
    '--bg': `#${s.bg}`, '--text': `#${s.tx}`, '--text-2': `#${s.mu}`, '--accent': `#${s.ac}`, '--line': `#${s.ln}`,
    '--line-2': `color-mix(in srgb, #${s.ln} 55%, #${s.mu})`, '--surface': `color-mix(in srgb, #${s.bg} 94%, #${s.tx})`,
    '--font-body': body, '--font-display': display, '--font-mono': fontStack(s.fm),
    '--bs': `${s.bs}px`, '--lh': String(s.lh), '--nsz': String(s.nsz), '--nw': String(s.nw), '--hsz': String(s.hsz), '--hw': String(s.hw),
    '--hls': `${s.hls / 100}em`, '--esz': String(s.esz), '--ew': String(s.ew),
    '--mw': `${s.mw}rem`, '--top': `${s.top}rem`, '--sg': `${s.sg}rem`, '--eg': `${s.eg}rem`, '--pg': `${s.pg}rem`, '--dw': `${s.dw}rem`,
  };
  const data = {
    'data-dates': s.dates, 'data-hst': s.hst, 'data-mono': s.mono, 'data-ul': s.ul,
    'data-rules': String(s.rules), 'data-nav': s.nav, 'data-bul': s.bul,
    'data-pages': String(s.pages), 'data-anim': String(s.anim),
  };
  return { vars, data, dark: luminance(s.bg) < 0.4 };
}

/* Mirrors the settings onto <html> for the first paint and for the 3D desk,
   whose UI and snapshot read the variables from the document root. */
export function applyStyle(s) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { vars, data, dark } = styleProps(s);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(data)) root.setAttribute(k, v);
  root.dataset.theme = s.p;
  root.dataset.themeMode = dark ? 'dark' : 'light'; // the desk's fallback snapshot picks by this
  root.style.colorScheme = dark ? 'dark' : 'light';
  ensureFonts(fontKeys(s));
}
