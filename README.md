sarthakg.dev

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve dist/ (no /api/guide: JARVIS answers offline)
npm run lint
```

Deployed on Vercel with zero config: `dist/` is the static site and
`api/guide.js` becomes a serverless function.

## The page

The home page is a film that plays as you scroll (below); work, projects and more
are plain text pages on the hash, with a fade-out and rise-in between them and
underlines that thicken on hover. One complementary pair, blue and orange: whole
walls of it in the film, navy ink on warm paper everywhere else, set in Fraunces
and Geist. The page never shows a scrollbar. Everything it says comes from
[`src/content/portfolio.js`](src/content/portfolio.js); the layout is
`src/site/Site.jsx` and the styles `src/site/site.css`, and both read a
settings object (fonts, sizes, spacing, where dates sit, how much detail,
colors) from [`src/site/style.js`](src/site/style.js). `applyStyle()` writes
those settings onto `<html>` as CSS variables and data attributes; the desk's
UI reads `--bg`, `--accent`, `--font-mono` and friends from there, and its
snapshot looks for `header.nav` and `main.site-main`.

### The film

It opens on the name in plaster on a sky-blue wall, with Lingua's quetzal sitting
on it and a sun that follows the cursor. Then a scene per job, each turning into
the next: the bird's feathers fill the picture and it flies on into Lingua's; a
card there turns over and is a Snapdragon chip; a voice message plays, its waveform
runs into the chip and comes out as words, and the words go into a calendar; the
chip is cut up into a wall of two hundred screens (VERG); they show one sky, and
the way into it leads underwater (Machine Intelligence Lab); the submarine's sonar
rings become a radio's (EdgeAI); a sheet of paper blows past into a storm of them,
filing itself into a drawer (FCI); and the last card comes back up with the page's
closing words on its back, and is the page.

The pictures are rendered in Blender ahead of time: [`film/`](film/README.md) has
the scenes and how to render them again. `src/site/film/` plays them:

- `player.js` downloads, unpacks and draws the frames. A scene is a short video in
  AV1, or H.264 for browsers without it, but it's looked up frame by frame with
  WebCodecs rather than played, so it can follow the scroll either way. The first
  two scenes come with the page (about 4.5 MB, 2.5 on a phone); the others wait
  for a scroll and stay two ahead. A film frame covers some eighteen pixels of
  scrolling, so each scene also has a map of how everything moves from one frame
  to the next, and the picture on screen is the exact moment in between. Where
  things move too fast for that, the scene has extra frames, which come last and
  only where there's memory for them. It draws with WebGL because the opening
  isn't a frame but its lamps, one picture each, added up live; that's how the
  sun can move.
- `Film.jsx` maps the scroll position to a moment of a scene and brings the words
  in and out. While scrolling, words only change opacity and transform: anything
  else is painted again, and over a whole screen that costs several frames.
  The closing words are real text too, carried along with the card by
  `card.js` from the corners `film/render.py` saves.
- `timing.js` says how many screens of scrolling each scene gets, and which
  moments to stop at (below).
- `framing.js` says how each scene is cropped and how it turns into the next. A
  scene comes to a stop on its last frame, cropped the way the next one is, and
  only then gives way, so there are never two of anything.
- `loading-html.js` and `loading.js` are the loading screen: the name pressed into
  the wall, filling with plaster as the film arrives. It's put into `index.html`
  by `vite.config.js`, so it's up before any script, and lines up with the first
  picture to the pixel (`name.json`, from `film/name.py`). It opens once the first
  two scenes are in, or after three seconds with the first alone. Visits that
  start on another page, and reduced motion, don't get one.
- `manifest.json` is written by `film/pack.py`.

It aims for the screen's own refresh rate and never less than 60 frames a second,
and gives things up rather than miss it. `pickVersion` in `player.js` chooses full
size or small from what the device can decode, its screen, memory, cores and
connection; a slow download moves the scenes still to come to the small version;
and `watch` in `Film.jsx` counts late frames while you scroll and, if there are
many, reads the pictures a quicker way, then lowers their sharpness, then their
size, then falls back to stills.

Scrolling glides to a stop with Lenis on every page (`src/site/glide.js`), which
also keeps the one clock everything draws by. On the film it helps along, too: one
scroll or swipe, however hard, can't run past the next of the moments in `STOPS`
(`timing.js`), and one that ends just short of it is brought there. Everywhere in
between, the page stays where it's left.

The words are `SCENES` in `src/content/portfolio.js`, real text over the picture.
A job without a scene is listed by name after the film. Portrait screens get
their own film, framed for them. With reduced motion, Data Saver, or no WebCodecs
or WebGL2, the page shows a still for each scene instead. The Style Lab's previews
leave all of this out.

### Style Lab

`/#lab` renders the real page at full width with a control panel on the
right, in five tabs: Presets (seven looks, fourteen approximations of
well-known minimal personal sites taken from their CSS, and your saved ones,
all as live thumbnails of the page), Fonts (every face rendered in itself), Layout
(name, headings, entry titles, dates, spacing, top of page), Content (intro
length, entry detail, bullets, sections, and the pages and motion switches)
and Colors (palettes, pickers, link style). With "Split into pages" on, the
site becomes a short home page (its lines are `HOME` in
`src/content/portfolio.js`) plus `#work`, `#projects` and `#more`; with
"Page transitions and link hover" on, pages fade out and rise in and links
animate on hover, with mutex.nyc's timings (fade 200ms, rise 50px over 500ms
after 250ms; underline 1px at 40% to 2px at full over 300ms). Both honor
`prefers-reduced-motion`. Click anything on the page to jump to its controls. Pin the current
look to compare it side by side with whatever you change next; Undo and Redo
(Ctrl+Z, Ctrl+Shift+Z) step through changes; Desktop/Phone switches the
preview width. The code at the bottom of the panel (`SG1:…`) describes the
whole combination and loads back through "Load a code". To make one the live
look, paste it into `DEFAULT_CODE` in `src/site/style.js` and list the fonts
it names in `index.html` (the lab loads fonts on demand; the live page should
not wait for JavaScript to ask for them). The lab is a lazy chunk; the page
never downloads it.

## View in 3D

The **View in 3D** button (in the nav and the footer) morphs the page into a
monitor on a desk at 2am. Every object opens part of the portfolio, the
monitor is a working terminal, and JARVIS answers questions typed into it.

- Links: `/?view=3d` opens the desk directly; `/?view=3d&focus=phone` opens
  it looking at an object (any id from `src/content/desk.js`). The browser's
  back button leaves the desk.
- The persistent **Overview** button returns from any object and recenters
  the room. **Display** opens the quality controls. In the terminal, Shift+Tab
  moves focus to Overview; Tab still completes commands.
- The desk's code and models are fetched on intent (hovering, focusing or
  touching the button) and live in `src/three/`. The GPU check waits for the
  click: on some drivers the WebGL context it makes stalls the page's drawing
  a while later, and the home page's film would show it. Until then the
  page is React, the content, one stylesheet and the film. The physics
  engine is prefetched on toy hover or after the ready desk has been idle;
  Data Saver skips prefetching. Physics starts on a grab or a notepad tear.
- Without WebGL2 the button doesn't appear.
- Everything on the desk is modeled and textured in code, except four small
  CC0 models in `public/3d/models/`. All sound is synthesized. See
  [ASSETS.md](ASSETS.md) for credits.

### Quality

The desk picks a tier from the GPU (detect-gpu, with its benchmark files
self-hosted in `public/3d/benchmarks/`), then trades pixel ratio for frame
rate as it runs and drops a tier only if that isn't enough. The tier is
worked out from the click, while the rest of the desk loads, and remembered
per GPU and screen, so later visits skip it.

Every shader the tier needs is linked before the scene's first frame, a few
at a time on the driver's threads (`src/three/systems/warm.js`), so the page
stays responsive while the desk boots and the entry animation doesn't stall.
Changing tier holds the last frame while the new shaders link.

| Tier | Post-processing | Lamp shadows | Pixel ratio | Extras |
| --- | --- | --- | --- | --- |
| high | bloom, selective depth of field, grain, vignette, fringe | 2048 | up to 2 | light cone, dust, rain on glass |
| mid | bloom, vignette | 1024 | 0.85–1 | light cone, dust, rain on glass |
| low | none | baked contact shadows | 0.75 | simplified window and fewer lights |

`quality high|mid|low|auto` in the terminal pins or releases the tier (it's
remembered), and `?quality=low` pins it for one visit. Rendering stops while
the tab is hidden; after leaving, the desk stays parked for 45 seconds so a
quick return is instant, then it is unmounted and its GPU memory released.
Display controls can override the initial URL preference. Automatic quality
continues monitoring throughout the visit. Depth of field is disabled in the
overview and on text-bearing screens to keep them sharp.

### Debug mode

In `npm run dev` only, add `?debug` (for example
`http://localhost:5173/?view=3d&debug`) for r3f-perf's frame stats and a leva
panel with tier, post-processing, exposure, lamp, lights, party mode and
reduced motion. Neither library is in the production build.

`window.__desk` is always there for poking at the scene from the console and
for the test scripts: `__desk.focus('phone')`, `__desk.run('help')`,
`__desk.stats()` (draw calls, triangles, textures and programs for the last
frame), `__desk.state` and more (see `src/three/debug.js`).

Test scripts (Playwright, against `npm run dev` on port 5199:
`npx vite --port 5199 --host 127.0.0.1`):

| Script | Checks |
| --- | --- |
| `node scripts/shoot.mjs --mode 3d --poses overview,monitor,…` | screenshots of each pose at 1440x900 and 390x844, console errors |
| `node scripts/bundle-check.mjs` | after `npm run build`: the page loads no desk code before intent |
| `node scripts/physics-test.mjs` | grabbing and throwing, paper, easter eggs |
| `node scripts/sound-test.mjs` | audio unlock, levels of every effect, on/off |
| `node scripts/film-test.mjs` | the home page's film: every scene plays, its words come and go and fit, the message becomes an event, the last words come up on the card, the light follows the pointer, scenes meet without doubling, a flick or a swipe stops at every moment, the picture is as sharp moving as still, leaving and returning, turning the screen, reduced motion, the way into the desk; `--part desktop`, `phone`, `rest`, `stops`, `moving` and `desk` don't depend on each other; `--perf` measures frame times |
| `node scripts/guide-test.mjs` | the JARVIS handler against a fake Gemini (no server needed) |
| `node scripts/guide-ui-test.mjs` | asking JARVIS in the terminal |
| `node scripts/quality-test.mjs` | tiers, hidden-tab pause, dispose and return, `?debug` |
| `node scripts/mobile-test.mjs` | taps, the thumb HUD, typing on the monitor, dragging with a finger |
| `node scripts/desk-regression.mjs` | panel bounds, Overview, terminal focus, quality controls, mobile framing, snapshot disposal, loading cancellation; accepts `--url` for a production preview |
| `node scripts/desk-loading-regression.mjs` | quality changes during exit and hidden-tab recovery, rapid tier changes, reduced-motion entry and exit; accepts `--url` for a dev server or production preview |
| `node --test scripts/desk-warm-test.mjs` | shader scheduling, stalled drivers, cancellation, context loss, and renderer-state restoration; no browser needed |
| `node scripts/desk-mechanics-test.mjs` | real keyboard travel, lamp dragging and switching, resting and nudged cans |
| `node scripts/desk-quality-cards-regression.mjs` | real clicks on quality labels and individual corkboard cards, desktop and mobile |

### Add a project

Append an entry to `PROJECTS` in
[`src/content/portfolio.js`](src/content/portfolio.js), the single source of
truth for both the page and the desk:

```js
{
  id: 'my-project',              // url-safe; used by `open my-project`
  name: 'My Project',
  visual: 'timeline',            // the 2D card's illustration (see the other entries)
  period: '2026',
  award: '1st Place',            // optional
  stack: ['React', 'Node.js'],
  desc: 'One sentence about it. **Bold** marks highlights.',
  bullets: ['What you built.', 'What it achieved.'],
}
```

That's all. It appears on the page, as a card on the desk's corkboard,
as `~/projects/my-project.md` in the terminal, under `open my-project`, and
in JARVIS's answers, online and offline. The corkboard has room for eight
cards and pins the first eight projects in the list; any beyond that are
still everywhere else.

## JARVIS, the 3D desk's guide

In View in 3D, anything typed into the monitor's terminal that isn't a
command goes to JARVIS. With a Gemini key it answers through
[`api/guide.js`](api/guide.js), a Vercel function that streams from the
Gemini API and can move the camera or open a card. Without one, or when the
free quota runs out, the desk answers from its offline engine
([`src/three/guide/offline.js`](src/three/guide/offline.js)), which knows the
same content. Either way JARVIS only answers from
[`src/content/portfolio.js`](src/content/portfolio.js).

### Get a free Gemini API key

1. Go to [Google AI Studio's API keys page](https://aistudio.google.com/apikey)
   and sign in with a Google account.
2. Click **Create API key**. If it asks for a Google Cloud project, let it
   create a default one.
3. **Keep billing off.** Don't click "Set up billing" or link a billing
   account. A key without billing stays on the free tier: it can't be charged,
   and when the daily quota runs out Gemini returns "rate limited" and the desk
   quietly switches to offline answers. Current free limits are on the
   [rate limit page](https://aistudio.google.com/rate-limit).
4. Copy the key. Treat it like a password: never commit it or paste it into
   client code.

### Use it locally

1. Copy `.env.example` to `.env.local` in the project root (`.env.local` is
   git-ignored) and paste the key:

   ```
   GEMINI_API_KEY=your-key-here
   ```

2. Restart `npm run dev`. The dev server serves `/api/guide` with the same
   handler as production, so no Vercel CLI is needed.
3. Open the site, click **View in 3D**, and type a question, for example
   `what did you build at qualcomm?`

### Use it on Vercel

1. In the Vercel dashboard, open the project, then **Settings → Environment
   Variables**.
2. Add `GEMINI_API_KEY` with the key, for Production and Preview.
3. Redeploy. `api/guide.js` is picked up automatically; no `vercel.json` is
   needed.

### Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Turns on the live guide. Read only on the server. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Any model the key can use, e.g. `gemini-3.6-flash` for longer, richer answers. |
| `GEMINI_THINKING` | `low` | Thinking level (`minimal`, `low`, `medium`, `high`), or `default` to let the model choose. Lower is faster. |

### Guardrails

- Questions are capped at 500 characters; answers at about 80 words (by
  prompt) and 900 characters (enforced).
- Each IP gets 6 questions a minute and 60 a day. The counter lives in memory
  on each function instance, so it's a speed bump rather than a wall; Gemini's
  own free-tier limits are the backstop.
- The model can only point the camera at desk objects, open cards and open
  links from fixed allowlists. The server checks every call against
  `src/content/desk.js` and `portfolio.js` before the browser sees it.
- Requests from other sites' pages are refused.
- On the free tier Google may use prompts to improve its products. The
  portfolio is public anyway, but visitors' questions are sent to Google too.

`node scripts/guide-test.mjs` checks the handler against a fake Gemini (no
key needed), and `node scripts/guide-ui-test.mjs` checks the terminal end to
end against `npm run dev`.

