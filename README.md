sarthakg.dev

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
