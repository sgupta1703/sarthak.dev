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

Text only, in the manner of mutex.nyc: Libre Caslon Text on a cream ground, a
short home page of one-line facts, then work, projects and more pages on the
hash, with a fade-out and rise-in between pages and underlines that thicken
on hover. Everything it says comes from
[`src/content/portfolio.js`](src/content/portfolio.js); the layout is
`src/site/Site.jsx` and the styles `src/site/site.css`, and both read a
settings object (fonts, sizes, spacing, where dates sit, how much detail,
colors) from [`src/site/style.js`](src/site/style.js). `applyStyle()` writes
those settings onto `<html>` as CSS variables and data attributes; the desk's
UI reads `--bg`, `--accent`, `--font-mono` and friends from there, and its
snapshot looks for `header.nav` and `main.site-main`.

### Style Lab

`/#lab` renders the real page at full width with a control panel on the
right, in five tabs: Presets (six looks, fourteen approximations of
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
- The desk's code, models and GPU check are fetched on intent (hovering,
  focusing or touching the button) and live in `src/three/`. Until then the
  page is React, the content and one stylesheet. The physics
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
worked out while the desk's code downloads and remembered per GPU and screen.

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

## Secret notes

A private, shared notepad behind the desk's terminal, for two people who
know one word. Type the word on its own line in the terminal and the notes
open: give a name for the session, then every line you enter is a message,
Enter alone refreshes, `del N` deletes line N, and `lock` or Esc closes them
(so does `exit`, a desk reset or leaving the page). The word is never sent to
JARVIS and never leaves the browser.

### How it stays secret

- The browser turns the word into 64 bytes with PBKDF2 (310,000 rounds,
  `src/three/terminal/vaultCrypto.js`). Half is the AES-GCM key that encrypts
  every note in the browser; the other half, as hex, is a token the browser
  shows the server.
- The server (`server/notes.js`, deployed as `api/notes.js`) holds only
  `NOTES_AUTH_HASH`, the SHA-256 of that token, and the ciphertext. It cannot
  read the notes, and the token does not reveal the key.
- The repository holds no secrets: this file, the code and the public salt
  give an attacker nothing without the word. The database holds ciphertext.
  The environment holds a hash of a derived value.
- An address that tries eight wrong words in a minute, or sixty in a day, is
  refused; browsers on other sites are refused outright.
- The word is only ever tried as a whole single line without spaces, so
  ordinary questions never pay for the derivation.

What this does not protect against: a weak word. Anyone who guesses it reads
everything, and with the hash in hand a determined attacker can try words
offline at about a thousand a second per core. Use a long word, or two joined,
and keep it off chat logs. Changing the word makes old notes unreadable, by
design; `del` them first if you want them gone rather than orphaned.

### Set it up

1. Storage: in Vercel, open the project, then **Storage → Create → Upstash for
   Redis** (free tier) and connect it. That adds `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` to the project. Pull them into `.env.local` with
   `vercel env pull`, or leave them out locally: `npm run dev` then keeps
   notes in `.notes-dev.json` (git-ignored).
2. The word: run `node scripts/notes-setup.mjs --write`. It asks for the word
   twice with the echo off, prints `NOTES_AUTH_HASH=…`, writes it to
   `.env.local`, and forgets the word. Nothing else ever stores it.
3. Put the same `NOTES_AUTH_HASH` line in Vercel → Settings → Environment
   Variables (Production and Preview), redeploy, and tell the other person
   the word in person.

`node scripts/notes-test.mjs` checks the handler and the crypto end to end
with an in-memory store, no Redis or network needed.
