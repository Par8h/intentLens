# IntentLens: deployment

## Recommended host: Vercel Hobby (free)
Why: Next.js runs natively, deploys on every git push, free for personal and
non-commercial projects (a case-study prototype qualifies), and API routes run as
serverless functions. Check the current Hobby limits at
https://vercel.com/docs/plans/hobby before you start; they change over time.

### Steps (first deploy, about 10 minutes)
1. Create a GitHub repo (private is fine) and push this project:
   `git init && git add . && git commit -m "phase 0" && git branch -M main`
   `git remote add origin <your repo URL> && git push -u origin main`
2. Sign in at https://vercel.com with GitHub (Hobby plan, no card needed).
3. "Add New... > Project", import the repo. Framework preset: Next.js. Keep defaults.
4. Environment variables: leave empty for the first deploy (the app must work without them).
5. Deploy. You get a URL like `https://intentlens-<you>.vercel.app`.
6. Every push to `main` redeploys. Every other branch gets its own preview URL,
   which is a safe way to try changes before showing them.

### Turning on live AI labels (optional, free)
1. Get a free Gemini API key in Google AI Studio (https://aistudio.google.com).
2. In AI Studio, copy the exact ID of a current Flash or Flash-Lite model
   (`gemini-3.5-flash-lite` worked in December 2026; `gemini-2.5-flash` is closed
   to new keys). Model IDs change often; never rely on an ID from a tutorial.
   The app calls Google's Interactions API (D-014).
3. In Vercel: Project > Settings > Environment Variables, add
   `LLM_PROVIDER=gemini`, `GEMINI_API_KEY=<key>`, `GEMINI_MODEL=<model id>`.
4. Redeploy (Deployments > ... > Redeploy). `/api/health` should show `"llm": "configured"`.
5. Optional: put the same three variables in `.env.local` and run `npm run fixtures`
   so the committed sample fixtures carry LLM labels. The script stops without
   writing if any LLM call fails.

Notes:
- Free-tier quotas are small (a handful of requests per minute). The app's cache,
  fixtures and rate limit keep the demo inside them.
- On Gemini's free tier, Google may use prompts to improve its products. Only
  public article text is sent; never send anything private.
- Alternative: `LLM_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`
  (paid usage, but small for a demo).

### Before you share the link
- Open it in a private window on desktop and phone.
- Run the demo script in `docs/PRD.md` section 8 with AI labels on and off.
- Check `/api/health`.

## Alternative: Replit
Replit's free Starter plan is no longer offered to new accounts (from November
2026), and a Starter account's one free published app goes offline after 30 days
(re-publishable). Use Replit only if you already have Core or an existing Starter
account and need an in-browser editor. If you do:
1. Import the GitHub repo into Replit.
2. Run command `npm run build && npm run start`; set the secrets in Replit Secrets.
3. Publish as an Autoscale deployment (Core) or your free published app (Starter).
Check current terms at https://docs.replit.com/billing/plans before relying on it.

## Other free fallbacks
Netlify and Render also host Next.js apps; Render's free web services sleep when
idle (slow first load). Vercel remains the default because it needs no config.

## Environment variables (all optional)
| Name | Example | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER` | `gemini` / `anthropic` / `off` | Which provider the LLM tier uses |
| `GEMINI_API_KEY` | | Gemini key |
| `GEMINI_MODEL` | copy from AI Studio | Gemini model ID |
| `ANTHROPIC_API_KEY` | | Anthropic key |
| `ANTHROPIC_MODEL` | copy from Anthropic docs | Claude model ID |
| `APP_VERSION` | `0.1.0` | Shown in /api/health |
| `UPSTASH_REDIS_REST_URL` | `https://<name>.upstash.io` | Optional shared label cache (must be https) |
| `UPSTASH_REDIS_REST_TOKEN` | | Its REST token |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | | Same, under the names Vercel's Upstash integration sets |

### Turning on the shared cache (optional, free)
1. Create a free Redis database at upstash.com (or add the Upstash integration
   from the Vercel Marketplace, which sets the `KV_REST_API_*` variables for you).
2. Copy the REST URL and token into the project's environment variables.
3. Redeploy. `/api/health` then reports `"cache": "redis"`.
With nothing set, or `app.json` `cache.remote.enabled` false, the app uses the
in-memory cache as before. A Redis error or a read slower than
`cache.remote.timeoutMs` counts as a cache miss, never a failed request (D-020).
Labels made from pasted text are then shared across visitors until their TTL
ends, so do not paste private text into a deployment with the shared cache on.

## Known serverless behaviour
- Each function instance has its own memory, so the in-memory cache is per
  instance and resets on cold starts. Fixtures cover the demo. Set the Upstash
  variables above to share labels across instances and cold starts.
- API routes run on Node.js because `cacheComponents` is on. Do not add
  `export const runtime`: Cache Components rejects it (see DECISIONS D-008).
- `.npmrc` sets `legacy-peer-deps=true`. Vercel reads it, so its install matches
  local installs (see DECISIONS D-009).
