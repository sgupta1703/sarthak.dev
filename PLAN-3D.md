# View in 3D: The Desk at 2am

A lazy-loaded 3D mode that morphs the page into the monitor of a night-time
desk. Every object on the desk opens a piece of the portfolio, the monitor is a
working terminal, and a guide called JARVIS answers questions. This file records
what the repo audit found, the decisions taken, and how the work is laid out.

## Audit findings

> **Nov 2026:** the 2D page was rebuilt as plain text (README, "The page"). The Styling, Animation, Backdrop, three.js and Fonts rows below describe the old page: there is no particle cloud or Lenis any more, the desk's galaxy lives in `src/three/scene/galaxyShape.js`, the page's tokens come from `src/site/style.js`, the fonts are Libre Caslon Text and Geist Mono, and View in 3D is a plain button in the footer (and in the nav, where the page has one).

| Area | Finding | Consequence |
|---|---|---|
| Framework | Vite 7 + React 19, plain JS/JSX, ESLint flat config | All 3D code is JS/JSX; spec file names map `.ts(x)` → `.js(x)` |
| Hosting | Vercel (response headers), zero-config, no `vercel.json` | `api/guide.js` as a Vercel Function |
| Styling | Hand-written CSS with tokens on `:root`; 12 themes (6 light, 6 dark), default follows the system | 3D accent is derived from the live `--accent` |
| Animation | Framer Motion (no anime.js); Lenis smooth scroll | Camera easing is done in `useFrame`; Lenis is paused while the desk is open |
| Backdrop | A scroll-driven particle cloud (`MorphCloud`), not a starfield | "Lights Out" uses the site's own galaxy; the cloud stops drawing while the desk is open |
| three.js | Already in the 2D page: `MorphCloud` loads three + R3F on every visit | Rule interpreted as "nothing *new* for 3D loads before intent"; three/R3F are shared |
| Content | `src/site/data.js` (now `src/content/portfolio.js`), plus some copy hardcoded in `Sections.jsx` | Moved to `src/content/portfolio.js`; About/education/contact copy extracted |
| Fonts | Geist + Geist Mono from Google Fonts | Terminal uses Geist Mono (`--font-mono`) |

## Decisions (agreed with Sarthak, Oct 2026)

- The 2D base is the live site; the unfinished Dynamic Island / editorial redesign was stashed (`git stash list`).
- Minor is **Economics** (the brief said Accounting). Coursework comes from the résumé; GPA and phone number stay out.
- FCI, VERG and the awards get objects: a Rolodex, a film reel and a trophy.
- JARVIS runs on **Gemini's free tier** (no Anthropic key), server-side at `/api/guide`, with an offline keyword engine as the fallback and the default when no key is set.
- No reference material for SubjuGator or the EdgeAI hardware: stylized, unbranded models (a software-defined-radio board for EdgeAI).
- Extra dev dependencies approved: `playwright`, `@gltf-transform/cli`.

## Deviations from the brief, and why

- **html-to-image is not used.** It shrinks every font size by up to 1px (`Math.floor(px) - 0.1`) and drops the styling of inline SVG children, so the crossfade visibly jumps. `src/three/snapshot.js` is a ~200-line DOM → SVG `foreignObject` serializer that copies exact computed styles, handles pseudo-elements, images, canvases and sticky/fixed layers, and embeds the fonts. Measured: the captured frame differs from a real screenshot only where the particle cloud moved.
- **Nav button reads "3D"** (with a cube icon and `aria-label="View in 3D"`). The full label pushed the nav past its 900px pill. Mobile gets a full "View in 3D" button in the hero.
- **three.js on the 2D page** (see audit). The 2D page downloads none of the desk's chunks until hover/focus/touch on the button; verified by `scripts/bundle-check.mjs`. There is no idle prefetch.
- **The exit snapshot is reused** when the window size hasn't changed (the page can't change underneath while hidden). A fresh capture runs otherwise.

## Architecture

```
src/content/portfolio.js   content: one source of truth (2D, desk, terminal, JARVIS, API)
src/content/desk.js        desk objects ↔ content; allowlists for `open` and the guide's tools
src/site/stage.js          pause/capture handles the desk uses (only `paused` is set now; the page has no canvas to capture)

src/three/                 main bundle: launch.js, View3DButton.jsx, View3DHost.jsx, view3d.css
  snapshot.js              lazy: viewport capture for the morph
  Experience.jsx           lazy root: overlay, canvas, DOM layers
  store.js · fx.js · config.js · debug.js
  scene/                   Room, Desk, Monitor, Keyboard, Laptop, Phone, DevBoard, Shelf, SubjuGator,
                           Corkboard, Books, Lamp, Window, Props …
  systems/                 Morph, CameraDirector, poses, Hotspots, Lighting, Effects, Quality,
                           Physics (lazy), Audio, Achievements
  terminal/                surface (canvas renderer), shell, vfs, commands
  guide/                   offline engine, streaming client
  materials/               procedural shaders (wood, metal, plaster, fabric, screen, rain …)
  ui/                      HUD, panels, palette, toasts, loader
api/guide.js               Vercel Function → Gemini, tool calls validated against src/content/desk.js
scripts/                   shoot.mjs (screenshots + morph diff), bundle-check.mjs, fallback-snapshots.mjs
```

**Entry.** Button → `desk:open` event → the host loads the `Experience` chunk and
captures the viewport in parallel → the canvas mounts transparent with the camera
placed so the panel's snapshot fills the viewport exactly (distance solved from
FOV and aspect; letterboxed inside the panel when aspects differ) → shaders compile
→ 260ms crossfade → the page is hidden (`visibility`, scroll kept), made `inert`,
Lenis and the cloud pause → 1.85s dolly-out on a bezier arc while the lights ramp
from screen-only; the panel glitches into the terminal and post-processing comes
on behind the flicker. Exit reverses it and parks the canvas (`frameloop="never"`).

**URL.** `?view=3d` is pushed on entry; `&focus=<object>` tracks the camera via
`replaceState`; the browser's back button exits. Deep links boot straight into
the room behind a BIOS screen.

**Exact crossfade.** The snapshot is drawn unlit and un-tone-mapped while the
composer is off; tone mapping, bloom and grain come on only after the panel has
switched to the terminal.

## Risks

| Risk | Mitigation |
|---|---|
| Capture fidelity on Safari (foreignObject taint, fonts) | Taint check after drawing; `public/3d/site-snapshot*.webp` fallback; 3.5s timeout |
| Draw calls with many procedural props | Merged static geometry per material, instanced keys/books, one shadow caster |
| Mobile GPUs | detect-gpu tiers + PerformanceMonitor; low tier drops post, volumetrics and rain refraction |
| Free LLM quota / outages | Offline engine answers from the same content; endpoint failures fall back silently |
| Asset licensing | Procedural first; every downloaded asset logged in `ASSETS.md` with its license |
| Real-device FPS | Measured here only on a desktop GPU; draw calls, triangles and payload are checked in CI scripts, but frame rate on an M1 Air and a mid-range Android needs a manual check |

## Phases

1. Content extraction, scaffolding, lazy loading, morph with a gray-box room
2. Modeling, materials, lighting, post (look review)
3. Terminal, virtual filesystem, command palette
4. Hotspots, camera director, object interactions
5. Physics, easter eggs, achievements
6. Sound
7. JARVIS guide (Gemini) and offline fallback
8. Quality tiers, mobile, accessibility, polish
