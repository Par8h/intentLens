# IntentLens: build plan

Rules for Claude Code:
- Work on the first phase that has unchecked boxes. Finish it before starting the next.
- A box is ticked only when its check has actually been run and passed.
- End every phase with `npm run verify` passing AND a build with no env vars set.
- After each phase: add a line to `CHANGELOG.md`, commit with message `phase N: <summary>`.
- If a phase reveals a needed design change, add an entry to `docs/DECISIONS.md` first.

---

## Phase 0: deployable skeleton
- [x] Next.js App Router + TypeScript strict + Tailwind + ESLint set up in this folder, keeping every existing kit file (create-next-app refuses non-empty folders: scaffold into a temporary folder and move the generated files in, without overwriting README.md or .gitignore entries)
- [x] Scripts in package.json: dev, build, start, lint, typecheck (`tsc --noEmit`), test (vitest), verify, fixtures
- [x] `engines.node` set to ">=20"; `.nvmrc` with 20
- [x] `src/lib/env.ts` (all vars optional) and `src/lib/config.ts` (loads + validates every `config/*.json`; fails the build on invalid config)
- [x] `/api/health` returns `{ ok: true, data: { status: "up", llm: "configured" | "off", version } }`
- [x] Layout with top nav (Overview, Analyze, Auction, Deals, Experiment, How it works), placeholder pages, footer "Prototype for the Media.net APM case study"
- [x] `.gitignore` covers `.env*.local`, `.next`, `node_modules`; `.env.example` kept
- [x] Check: `npm run verify` passes; `npm run build` passes with no env vars
- [x] Check: user has pushed to GitHub and the Vercel deployment shows the skeleton (ask the user to confirm the URL; see docs/DEPLOY.md)

## Phase 1: core domain (pure logic + tests)
- [x] `core/contracts.ts`: every schema in docs/DATA_CONTRACTS.md
- [x] `core/url.ts`: normalise (strip utm_*, gclid, fbclid, fragments; lowercase host; remove trailing slash) + tests
- [x] `core/taxonomy.ts` over `config/taxonomy.json` + tests
- [x] `core/targeting.ts`: hard filters with reasons; relevance = weighted category/intent/keyword/sentiment match + tests (include an exclusion case for each filter)
- [x] `core/auction.ts`: floors by tier1 x intent multiplier; deal priority; first price; control mode (domain/site-list targeting, no context) + tests
- [x] `core/bidRequest.ts` + snapshot test
- [x] `core/deals.ts`: deterministic ID, matching pages, reach + tests
- [x] `core/experiment.ts` + `lib/random.ts`: same seed gives identical output (test); CI math tested on a known case
- [x] Check: `npm test` shows all core tests passing; coverage of `src/core` above 85%

## Phase 2: pipeline without AI
- [x] Load `data/sample-pages/*.json` (validated)
- [x] `classify/heuristic.ts`: categories from keyword hits, intent from cue phrases, sentiment from a small lexicon, suitability from risk terms with context (e.g. "crash" in a sports or finance context is not a safety risk), sensitive flags, quality from length/structure. All lists in `config/taxonomy.json`
- [x] `classify/fixture.ts` and `cache.ts` (LRU, TTL by section from `app.json`)
- [x] `analyzePage.ts` orchestrator + `/api/analyze` for `sampleId` and `text`
- [x] `scripts/generate-fixtures.ts` + `npm run fixtures` writes `data/fixtures/<id>.json`
- [x] Heuristic evaluation test: on the 8 sample pages, tier1 category matches `expected` on at least 6 and suitability on at least 6
- [x] Check: verify passes; fixtures committed

## Phase 3: live URLs and the AI tier
- [x] `fetchPage.ts`: http/https only; resolve DNS and block private, loopback, link-local and metadata IPs; 6 s timeout; 2 MB cap; follow at most 3 redirects re-checking each; realistic User-Agent naming the project. Tests for blocked cases
- [x] `extract.ts` with @mozilla/readability + linkedom; fail clearly on empty text (paywall/JS-only) with code FETCH_FAILED
- [x] `providers/types.ts` (`LlmProvider.generateJson(prompt, schema, {timeoutMs})`), `gemini.ts` (REST generateContent with JSON response type, model from `GEMINI_MODEL`), `anthropic.ts` (REST Messages API, model from `ANTHROPIC_MODEL`), `mock.ts` for tests
- [x] `classify/llm.ts`: one prompt producing the ContextSignal fields; parse with zod; on any failure return heuristic + `fallbackReason`
- [x] Router: heuristic first, LLM merge if enabled; text truncated to ~12k characters before sending
- [x] `rateLimit.ts`: 10 live analyses per IP per 10 minutes (values in `app.json`); fixtures and cache hits are not limited
- [x] `/api/analyze` accepts `url`
- [x] Check: with no key, a pasted URL returns a heuristic signal with `fallbackReason: "no LLM provider configured"`; with a key, `source: "llm"`
- [x] Optional: user runs `npm run fixtures` with a key so committed fixtures carry LLM-quality labels

## Phase 4: Analyzer and Auction screens
- [x] Analyzer: sample picker, URL input, text input; ContextSignal card (chips for categories with confidence bars, intent badge + rationale, suitability badge + flags, sentiment, quality meter, entities, keywords, summary); source/latency/cache badges; JSON toggle; loading and error states
- [x] `/api/auction` + Auction screen: page picker, geo picker, mode toggle, "compare both" view; bid request JSON panel with context fields highlighted; candidates table with eligible/ineligible and reasons; winner card with clearing price and floor; timing strip (cache lookup vs auction)
- [x] Check: demo steps 2 and 3 of docs/PRD.md section 8 work end to end on the deployed URL

## Phase 5: Deals and Experiment screens
- [x] `/api/deals` + Deal builder: rule controls, live matching pages with reasons, deal ID, simulated reach, `pmp` snippet with copy button
- [x] `/api/experiment` + Experiment screen: N and seed inputs; metric cards with CIs; lift; verdict; bar chart treatment vs control (simple SVG or a small chart library); "Simulated" label on every number
- [x] Check: demo steps 4 and 5 work; same seed gives same numbers after reload

## Phase 6: Overview, How it works, polish
- [x] Overview: thesis, guided 4-step demo with links, assumptions list
- [x] How it works: architecture diagram (SVG or HTML boxes), offline vs real-time split, latency budget table, tiered cost explanation, rollout plan (shadow -> holdout A/B -> vertical expansion), risks and mitigations
- [x] Consistent spacing/typography; responsive down to 375 px wide; accessible labels; favicon and page titles
- [x] Demo-mode banner shown when no LLM is configured ("Live AI labels off: using built-in classifier and pre-computed samples")
- [x] Check: Lighthouse accessibility score 90+ on Overview and Analyzer (run locally if possible, else manual review)

## Phase 7: hardening and handover
- [x] Error boundaries on every page; API errors shown as friendly messages
- [x] README: what it is, live URL placeholder, how to run, how to deploy, architecture link
- [x] Run the full demo script on the deployed URL with no key and with a key (with a key: production URL; no key: a Vercel preview deployment, which does not get the production-only key; see D-019)
- [x] `docs/DECISIONS.md` and `CHANGELOG.md` up to date
- [x] Check: `npm run verify` passes; deployed URL works in a private browser window on desktop and phone (verify passes; desktop and 375 px in a fresh tab; real phone in a private window confirmed by the owner on 2026-12-20)

---

## Backlog (only after Phase 7)
- [x] Embedding similarity: "find pages like this one" in the deal builder (word-based TF-IDF + category vectors, no key; D-020)
- [x] Heuristic vs LLM side-by-side on the analyzer (works on samples with no key)
- [x] Persistent cache via Upstash Redis free tier (`CacheStore` implementation; tested against a fake REST endpoint, not yet a live database)
- [x] Export a run (analysis + auction + experiment) as JSON
