# IntentLens

A contextual-targeting prototype built for the Media.net APM case study.

IntentLens reads a web page and labels it: what it is about, how close the
reader is to buying (intent stage), tone, brand suitability and quality. It then
shows what those labels change: which ad wins the auction and at what price, how
pages are packaged into a curated deal, and what lift a holdout test would
measure.

The thesis: contextual targeting has to win on performance, not only on privacy.
So the label goes beyond "what is this page about" to "what is the reader trying
to do, and is this a good place for my brand". It is computed offline once per
URL, attached to bid requests with a single cache read, sold as curated deals,
and proven with holdout tests.

**Live demo:** https://intent-lens-hazel.vercel.app/

All advertisers, publishers and articles are fictional. Experiment numbers,
reach and auction timings are simulated and labelled as such on screen.

## The five-minute demo
The Overview page walks through it with links. In short:

1. **Analyze** the Goa beach-stays sample: intent is comparison, suitability is low
   risk. Then the airline-incident story: medium risk, not blocked, with the reason.
2. **Auction** the same page with and without context: a hotel campaign wins
   through a deal at a higher price instead of a generic run-of-network ad.
3. **Deals**: the travel-intent deal, its deterministic ID and simulated reach.
4. **Experiment**: 20,000 simulated impressions, lift with 95% intervals, and a
   plain-language verdict.
5. **How it works**: the latency rule (the auction never waits for a model) and
   the tiered cost model.

Every screen works with no API key: sample pages use pre-computed labels and any
other page uses the built-in classifier. With a key, pasted URLs and text are
labelled by an LLM, and any LLM failure falls back to the built-in classifier
with the reason shown.

Also on the screens:
- **Analyzer**: "Built-in vs AI labels" compares the two classifiers field by
  field, and "Download run (JSON)" saves the signal, both auction modes and a
  simulated experiment as one file.
- **Deal builder**: "Find pages like this one" ranks similar sample pages by
  shared words and categories, and can add a match's category to the deal.

## Run locally
Needs Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run verify` | lint, typecheck, tests, production build (run before every commit) |
| `npm test` | unit and route tests (vitest) |
| `npm run fixtures` | relabel `data/sample-pages/` into `data/fixtures/` (uses the LLM if configured) |
| `npm run build && npm run start` | production build and server |

To turn on live AI labels locally, create `.env.local` (gitignored):

```bash
LLM_PROVIDER=gemini
GEMINI_API_KEY=your-key
GEMINI_MODEL=model-id-from-ai-studio
```

All variables are optional and listed in `docs/DEPLOY.md`, including the
Upstash Redis pair that shares labels across serverless instances. `/api/health`
reports whether the LLM tier is configured and which cache is in use.

## Deploy
Vercel Hobby (free). Push to GitHub, import the repo in Vercel, deploy; no
environment variables are needed. To turn on AI labels, add the three variables
above in Project > Settings > Environment Variables, then redeploy (new
variables only apply to new deployments). Full steps: `docs/DEPLOY.md`.

## How it is built
Next.js (App Router), TypeScript (strict), Tailwind CSS, zod, vitest. No
database: tunables live in `config/*.json`, validated at build time.

Code is in three layers, and imports point one way only:

- `src/app`: pages and API routes (`/api/analyze`, `/api/auction`, `/api/deals`,
  `/api/experiment`, `/api/health`)
- `src/pipeline`: the offline world, with I/O: page fetch (SSRF-guarded),
  extraction, classifiers (fixture, built-in rules, LLM), cache, rate limit
- `src/core`: pure logic: contracts, taxonomy, targeting, auction, bid request,
  deals, experiment

The auction path never fetches a page or calls a model; it reads a label that
already exists, or a cautious domain-level fallback.

| Document | What it covers |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | modules, data flow, and a change map of where each kind of change goes |
| [docs/PRD.md](docs/PRD.md) | problem, users, screens, scope, demo script |
| [docs/DATA_CONTRACTS.md](docs/DATA_CONTRACTS.md) | every schema and API body |
| [docs/DECISIONS.md](docs/DECISIONS.md) | why things are built this way |
| [docs/DEPLOY.md](docs/DEPLOY.md) | hosting and environment variables |
| [CHANGELOG.md](CHANGELOG.md) | what changed, phase by phase |

## Making changes
Most product changes are config edits, not code: campaigns in
`config/campaigns.json`, floors and bid rules in `config/auction.json`, deals in
`config/deals.json`, experiment assumptions in `config/experiment.json`,
categories and classifier rules in `config/taxonomy.json`. The build fails with
a clear message if a config file is invalid.

The repo was built with Claude Code. `CLAUDE.md` holds the project rules,
`PLAN.md` the phased build plan, and `.claude/skills/` has commands for common
changes (`/change-request`, `/add-campaign`, `/add-sample-page`, `/verify`).
