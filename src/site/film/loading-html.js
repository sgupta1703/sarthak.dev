/* The loading screen's markup. vite.config.js puts it in index.html, so it's up
   with the first paint, before any script. loading.js runs it.

   It's the opening's wall with the name pressed into it, one mould a letter,
   that fill with plaster as the film arrives. name.json (film/name.py) has the
   letters exactly where the first picture has them, so when the picture comes up
   behind, they only have to step out of the wall.

   In three layers: the moulds' floor, a slab of plaster behind each letter, and
   the wall over both with the letters cut out of it. Only the slabs move, and
   only by transform, so nothing the page does meanwhile can hold them up. */
import name from './name.json';
import { FRAMING } from './framing.js';

const [W, H] = name.size.wide;
const [TW, TH] = name.size.tall;
const [sx, sy, dx, dy] = name.tall;
const pc = (v, of) => `${((v / of) * 100).toFixed(2)}%`;

/* Same sums as `framing` in player.js. */
const place = (f, w, h) => `--p: min(max(100vw, var(--h) * ${(w / h).toFixed(4)}), 100vw / ${f.safe}); --x: calc((100vw - var(--p)) * ${f.x}); --y: min(0px, (var(--h) - var(--p) * ${(h / w).toFixed(4)}) * ${f.y});`;

const CSS = `
#loading { --h: 100vh; position: fixed; inset: 0 0 auto; height: var(--h); z-index: 90; overflow: hidden; background: #3d80c6; touch-action: none; transition: opacity .75s cubic-bezier(.4, 0, .3, 1); animation: load-late .5s 15s forwards; ${place(FRAMING.wide.opening, W, H)} }
@supports (height: 100lvh) { #loading { --h: 100lvh; } }
#loading > div { position: absolute; left: var(--x); top: var(--y); width: var(--p); aspect-ratio: ${W} / ${H}; }
#loading i { position: absolute; overflow: hidden; }
#loading b { position: absolute; inset: 0 0 -6%; border-radius: 50% 50% 0 0 / 7% 7% 0 0; background: linear-gradient(#fdf5ea, #f4e6d5); transform: translateY(101%); transition: transform .62s cubic-bezier(.32, .06, .22, 1); will-change: transform; }
#loading i:first-child b { animation: load-pour .75s .12s cubic-bezier(.32, .06, .22, 1) forwards; }
#loading .in b { transform: translateY(-5%); }
#loading svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; will-change: opacity; }
#loading .dip { transition: opacity .5s .2s; }
#loading.is-full .dip { opacity: .25; }
#loading.is-open { opacity: 0; pointer-events: none; }
@keyframes load-pour { to { transform: translateY(-5%); } }
@keyframes load-late { to { opacity: 0; visibility: hidden; } }
@media (max-aspect-ratio: 92/100) {
  #loading { ${place(FRAMING.tall.opening, TW, TH)} }
  #loading > div { left: calc(var(--x) + var(--p) * ${(dx / TW).toFixed(5)}); top: calc(var(--y) + var(--p) * ${(dy / TW).toFixed(5)}); width: calc(var(--p) * ${((W * sx) / TW).toFixed(5)}); aspect-ratio: ${W * sx} / ${H * sy}; }
  #loading .wall { fill: url(#load-tall); }
}
@media (prefers-reduced-motion: reduce), print { #loading { display: none; } }`;

export default function loading() {
  const boxes = name.letters.map((l) => [...l.box]);
  // Where two letters lean over each other, each slab keeps to its own side.
  boxes.forEach((b, i) => {
    const next = boxes[i + 1];
    if (next && next[0] > b[0] && b[2] > next[0]) b[2] = next[0] = (b[2] + next[0]) / 2;
  });
  const slabs = boxes.map(([l, t, r, b]) => `<i style="left:${pc(l, W)};top:${pc(t - 1, H)};width:${pc(r - l, W)};height:${pc(b - t + 2, H)}"><b></b></i>`).join('');
  const letters = name.letters.map((l) => l.d).join('');
  // The shade the wall's edge throws into a letter: on the mould, and fainter on the plaster.
  const dip = (ink, much, wide) => `<g clip-path="url(#load-in)"><use href="#load-name" transform="translate(4 6)" fill="none" stroke="${ink}" stroke-opacity="${much}" stroke-width="${wide}" filter="url(#load-soft)"/></g>`;
  const box = `viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"`;
  const stops = (list) => list.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('');
  return `<div id="loading" role="status" aria-label="Loading">
<style>${CSS}</style>
<div>
<svg ${box}><defs><clipPath id="load-in"><path id="load-name" d="${letters}"/></clipPath><filter id="load-soft"><feGaussianBlur stdDeviation="7"/></filter></defs>${dip('#0b3f7d', 0.62, 17)}</svg>
${slabs}
<svg class="dip" ${box}>${dip('#7a4a1c', 0.34, 11)}</svg>
<svg ${box}><defs>
<linearGradient id="load-wide" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1500" y2="1240">${stops([[0, '#98d0f7'], [0.3, '#78b9ee'], [0.62, '#61a6e6'], [1, '#4d93d4']])}</linearGradient>
<linearGradient id="load-tall" gradientUnits="userSpaceOnUse" x1="120" y1="-350" x2="620" y2="2100">${stops([[0, '#8fcbf6'], [0.36, '#73b5ed'], [0.62, '#5a9ede'], [0.9, '#488dcf']])}</linearGradient></defs>
<path class="wall" fill="url(#load-wide)" fill-rule="evenodd" d="M-4000-4000H8000V8000H-4000Z${letters}"/>
<use href="#load-name" transform="translate(1.6 2.4)" fill="none" stroke="#d9efff" stroke-opacity=".5" stroke-width="1.8"/></svg></div>
<script>if (/^#(work|projects|more|lab)$/.test(location.hash) || /[?&]view=3d/.test(location.search)) document.getElementById('loading').remove();</script>
<noscript><style>#loading { display: none; }</style></noscript>
</div>`;
}
