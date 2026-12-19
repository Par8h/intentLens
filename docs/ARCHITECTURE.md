# IntentLens: architecture

## 1. Shape in one picture

```
                 +-------------------- src/app (Next.js) --------------------+
 Browser  --->   |  pages: / /analyze /auction /deals /experiment /how-it-works |
                 |  api:   /api/analyze /api/auction /api/deals /api/experiment |
                 |        /api/compare /api/export /api/brief                |
                 +---------------------------|-------------------------------+
                                             v
                 +----------------- src/pipeline (I/O) ----------------------+
                 | analyzePage: cache -> fetch+extract -> classify -> cache   |
                 | classify: fixture | heuristic | llm (provider adapter)     |
                 | fetchPage (SSRF guard)  cache (LRU [+ Redis])  rateLimit   |
                 +---------------------------|-------------------------------+
                                             v
                 +----------------- src/core (pure logic) -------------------+
                 | contracts  url  taxonomy  targeting  auction  bidRequest   |
                 | deals  experiment  compareSignals  similarity  runExport   |
                 | briefRules                                                 |
                 +-----------------------------------------------------------+
                         ^ reads validated config from src/lib/config.ts
                         | (config/*.json)   seed data: data/
```

The split mirrors the real system: `pipeline` is the **offline** world (fetch,
classify, cache) and `core/auction` is the **real-time** world, which only ever
reads a ContextSignal that already exists.

## 2. Folder structure

```
.
├── CLAUDE.md  PLAN.md  INSTRUCTIONS.md  CHANGELOG.md  README.md
├── .claude/skills/            # slash commands for future changes
├── config/                    # all tunables (validated by zod)
│   ├── app.json               # feature flags, limits, timeouts
│   ├── taxonomy.json          # categories, keywords, intent cues, sensitive list
│   ├── campaigns.json         # seed campaigns
│   ├── auction.json           # floors, relevance weights, bid modifiers, bid request
│   ├── deals.json             # geo shares and seed deals
│   └── experiment.json        # base CTR/CVR, lift model, default N and seed
├── data/
│   ├── sample-pages/*.json    # original sample articles (inputs)
│   └── fixtures/*.json        # pre-computed ContextSignals (generated, committed)
├── docs/                      # PRD, ARCHITECTURE, DATA_CONTRACTS, DEPLOY, DECISIONS
├── scripts/generate-fixtures.ts
├── src/
│   ├── app/                   # routes and pages only; thin
│   ├── components/            # UI: ui/ primitives, analyze/, auction/; pure helpers (format, jsonLines) are unit-tested
│   ├── core/                  # pure domain logic
│   ├── pipeline/              # I/O: fetch, extract, classify, cache
│   │   ├── classify/{types,index,heuristic,llm,llmSchema,llmPrompt,fixture}.ts
│   │   ├── classify/rules/        # heuristic parts: categories, intent, sentiment, suitability, quality, extractors
│   │   ├── generated/registry.ts  # static imports of samples + fixtures, written by `npm run fixtures`
│   │   ├── fetchPage.ts  ssrf.ts  extract.ts  rateLimit.ts
│   │   ├── cache.ts  redisStore.ts  signalStore.ts
│   │   ├── compareClassifiers.ts  similarPages.ts  runExport.ts
│   │   └── providers/{types,index,http,gemini,anthropic,mock}.ts
│   └── lib/                   # config loader, env, random, http helpers
└── tests/{core,pipeline}/
```

## 3. Modules and responsibilities

| Module | Responsibility | Depends on |
| --- | --- | --- |
| `core/contracts.ts` | zod schemas + TS types for every shared object | zod |
| `core/configSchemas.ts` | zod schemas for config files (unknown keys rejected, `_` keys allowed) | zod, contracts |
| `core/text.ts` | whole-word phrase matching, rounding, FNV-1a hash | none |
| `core/url.ts` | normalise URLs (strip tracking params, lowercase host, drop fragments, trailing slash) | none |
| `core/taxonomy.ts` | lookups over taxonomy config; sensitive-category checks | contracts |
| `core/targeting.ts` | hard filters + relevance score per campaign, with human-readable reasons | contracts, taxonomy |
| `core/auction.ts` | first-price auction with floors, deal priority, contextual vs control mode | targeting |
| `core/bidRequest.ts` | build an OpenRTB 2.6-style request from page + ContextSignal; computes the floor | contracts, taxonomy |
| `core/deals.ts` | rules -> deal (deterministic ID), matching pages, reach estimate, seed-deal offers | taxonomy, text |
| `core/featureContracts.ts` | zod schemas for the post-MVP features: run export, classifier comparison, similar pages | zod, contracts |
| `core/compareSignals.ts` | field-by-field comparison of two labels for one page; agreement over single-value fields | taxonomy |
| `core/similarity.ts` | TF-IDF term vectors + category vectors, cosine ranking, shared terms (no key needed) | text |
| `core/runExport.ts` | assemble a run export (signal, both auction modes, experiment) and its file name | featureContracts |
| `core/briefRules.ts` | built-in brief parser: plain language -> deal rules with one note per choice; negated clauses never target; every word list from `deals.json` `brief` and taxonomy keywords | deals, taxonomy, text |
| `core/experiment.ts` | seeded A/B simulation, metrics, 95% CIs, z-test verdict | auction, bidRequest, deals, lib/random |
| `pipeline/fetchPage.ts` | safe fetch: http(s) only, ports 80/443, public IPs only (checked inside the socket's DNS lookup and on every redirect), 6 s deadline, 2 MB cap, HTML only | ssrf, node:http(s) |
| `pipeline/ssrf.ts` | blocklist of private, loopback, link-local/metadata, CGNAT, multicast and reserved ranges (IPv4, IPv6, mapped) | node:net |
| `pipeline/extract.ts` | Readability main-text extraction (body-text fallback), title, language; too little text -> FETCH_FAILED | @mozilla/readability, linkedom |
| `pipeline/classify/*` | Classifier interface; fixture, heuristic, llm implementations; tier router (`index.ts`) | core, providers |
| `pipeline/providers/*` | LlmProvider interface; Gemini (REST Interactions API), Anthropic (REST Messages API), mock; `providerFromEnv` | lib/env |
| `pipeline/cache.ts` | in-memory LRU keyed by normalised URL, TTL by page type | core/url |
| `pipeline/analyzePage.ts` | orchestrates cache -> fixture -> (fetch -> extract) -> classify -> cache; owns the instance-wide signal cache (`sharedSignalCache`) | all of pipeline |
| `pipeline/pageAuction.ts` | auction path: client signal / fixture / cache read / domain fallback -> deal offers -> bid request -> auction. Never fetches, classifies or writes the cache | core, cache, samples |
| `core/domainFallback.ts` | the cautious signal an unseen URL gets at bid time, from `auction.json` `domainFallback` | taxonomy |
| `pipeline/samples.ts` | validated sample pages and fixtures from the generated registry; `fixturePages()` pairs each sample with its fixture for deals and the experiment | core/contracts |
| `pipeline/dealBuilder.ts` | deal builder: validate category refs, `buildDeal` over fixture pages, reasons for left-out pages, seed-deal lookup | core/deals, core/taxonomy, samples |
| `pipeline/briefToRules.ts` | brief -> rules: LLM (taxonomy ids only, `briefPrompt.ts`) when configured and under the rate limit, else or on any failure the built-in parser with the reason | core/briefRules, providers, rateLimit |
| `pipeline/experimentRun.ts` | experiment: check N against `experiment.json` bounds, run `runExperiment` over fixture pages | core/experiment, samples |
| `pipeline/compareClassifiers.ts` | heuristic run + LLM label from fixture, cache or a live call (or the reason there is none); never writes the cache | analyzePage, classify, core/compareSignals |
| `pipeline/similarPages.ts` | similar pages for every sample, from fixtures and sample text; computed at build time for the deal builder | core/similarity, samples |
| `pipeline/runExport.ts` | recompute a run from a client signal: contextual + control auction, simulated experiment | pageAuction, experimentRun, core/runExport |
| `pipeline/redisStore.ts` | `UpstashRedisStore` (REST over fetch, timeout, schema-checked reads, never throws) and `TieredStore` (memory in front of Redis) | cache, lib/env |
| `pipeline/signalStore.ts` | picks memory or memory+Redis from env and `app.json` `cache.remote`; reports the kind for /api/health | redisStore, lib/env |
| `pipeline/inputError.ts` | `PipelineInputError` (code + message) that routes map to the error envelope | core/contracts |
| `pipeline/rateLimit.ts` | fixed window per IP for live analyses (URL fetches, pasted text) | none |
| `lib/config.ts` | load and validate `config/*.json` once, plus cross-file checks | zod, core/configSchemas, core/deals |
| `lib/http.ts` | `{ ok, data }` / `{ ok: false, error }` envelope helpers with output validation | zod |
| `lib/env.ts` | parse env vars; everything optional | zod |
| `lib/random.ts` | seeded PRNG (mulberry32) | none |

## 4. Request flows

**Analyze (offline world, run on demand in the MVP)**
1. `/api/analyze` receives `{ sampleId }` or `{ url }` or `{ text, title }`.
2. Normalise URL -> cache lookup -> fixture lookup (by sample id, or by a sample's
   normalised URL). Hit: return with `cache: "hit"`.
3. Miss: rate-limit check (URL and pasted text only) -> `fetchPage` -> `extract`.
4. Classifier router: heuristic always runs (fast baseline). If an LLM provider is
   configured and `app.json.llmEnabled` is true, call it with an 8 s timeout and
   merge its fields over the heuristic result. Any failure -> heuristic result
   with `source: "heuristic"` and a `fallbackReason`.
5. Validate with `ContextSignalSchema`, store in cache with TTL, return.

**Auction (real-time world)**
1. `/api/auction` receives `{ sampleId | url | signal, mode, geo }` and calls
   `pipeline/pageAuction.ts`.
2. Get the ContextSignal from the client copy, fixtures or the shared cache only.
   If missing, use the domain-level fallback signal from `auction.json`
   (mirrors "first impression never waits").
3. `dealOffersFor()` -> `buildBidRequest()` (floor and deals go in `imp`) ->
   `runAuction({ request, signal, campaigns, auction, mode })`, which reads the floor
   from the request as a real exchange would.
4. Return the bid request, every candidate with reasons, winner, clearing price,
   and a simulated timing breakdown (lookup ms, auction ms).

**Deals** and **Experiment** run entirely in `core` over fixtures and config.
`/api/deals` and `/api/experiment` are POST routes that call
`pipeline/dealBuilder.ts` and `pipeline/experimentRun.ts`; neither reads the
cache, fetches or classifies, so results are identical on every instance.

**Compare** (`/api/compare`): same input as Analyze. Runs the heuristic on the
page text; the LLM side is the sample's fixture, else a cached LLM label, else a
live LLM call when configured, else a reason. Charges the rate limit like a
live analysis; never writes the cache.

**Export** (`/api/export`): takes the client's signal, runs the auction in both
modes and the simulated experiment, and returns one `RunExport`. No fetch, no
model; the same inputs give the same file apart from `exportedAt`.

**Brief** (`/api/brief`): a plain-language description -> `DealRules`. The LLM
answers with taxonomy and geo ids only (anything else fails parsing and falls
back); the built-in parser in `core/briefRules.ts` answers with no key, when the
tier is off, at the rate limit, or on any LLM failure. Only LLM calls count
against the limit. The builder fills its form with the rules; `/api/deals` then
builds the deal as usual.

**Similar pages**: the deals page calls `similarPagesBySample()` at build time
(fixtures + sample text + `deals.json` `similarity`) and passes the lists as props.

**Shared cache (optional)**: `sharedSignalCache()` is memory only, or memory in
front of Upstash Redis when its env vars are set. Analyze reads and writes both;
the auction reads memory, then at most one Redis GET bounded by
`cache.remote.timeoutMs` (D-020).

## 5. Tiered classification (the cost story)
- Tier 0: fixture / cache (free, instant)
- Tier 1: heuristic keyword + cue scoring from `taxonomy.json` (free, ~5 ms)
- Tier 2: LLM structured output (free tier quota, ~1-5 s)
The UI always shows which tier answered. `How it works` explains how at scale
Tier 2 would run only for high-traffic or ambiguous pages.

## 6. Change map: where to make each kind of change

| I want to... | Touch | Do not touch |
| --- | --- | --- |
| Add or edit a campaign | `config/campaigns.json` | code |
| Add or edit a seed deal | `config/deals.json`, then the campaign's `dealIds` (the build prints the new id) | code |
| Change floors, bid modifiers, relevance weights or sub-scores | `config/auction.json` | `core/auction.ts` |
| Add a category, keyword list or intent cue | `config/taxonomy.json`, then `npm run fixtures` | classifiers |
| Add a sample page | `data/sample-pages/`, then `npm run fixtures` (also rewrites `src/pipeline/generated/registry.ts`) | code |
| Tune the built-in classifier | `taxonomy.json` `heuristic` block, then `npm run fixtures` | `pipeline/classify/rules/*` |
| Change the LLM prompt or output fields | `pipeline/classify/llm.ts` + `core/contracts.ts` + `docs/DATA_CONTRACTS.md` | callers |
| Add an LLM provider | new file in `pipeline/providers/`, register in `providers/index.ts` | classifiers, routes |
| Add a new signal (e.g. "urgency") | contracts -> heuristic -> llm prompt -> targeting weight in `auction.json` -> UI card | auction flow |
| Change auction rules | `core/auction.ts` + tests | pipeline, UI |
| Change experiment assumptions | `config/experiment.json` | `core/experiment.ts` |
| Add a page/screen | `src/app/<route>/page.tsx`, components, nav in `src/components/Nav.tsx` | core |
| Change the domain fallback signal | `config/auction.json` `domainFallback` | `core/domainFallback.ts` |
| Change look and feel | `src/components/` (`ui/PageHeader.tsx` for page titles), `@theme` tokens in `src/app/globals.css` (Tailwind v4) | logic |
| Change limits/timeouts/feature flags | `config/app.json` | code |
| Tune "find pages like this one" | `config/deals.json` `similarity` | `core/similarity.ts` |
| Tune "Describe the audience" (words for intent, risk, countries, negation) | `config/deals.json` `brief`; category words are `taxonomy.json` keywords | `core/briefRules.ts` |
| Change what the AI is asked when reading a brief | `pipeline/briefPrompt.ts` (+ `featureContracts.ts` and DATA_CONTRACTS if the answer's shape changes) | callers |
| Turn the shared Redis cache on or off | env vars (DEPLOY.md), `config/app.json` `cache.remote` | callers |
| Change what a run export contains | `core/featureContracts.ts` + `core/runExport.ts` + `docs/DATA_CONTRACTS.md` | routes |

## 7. Extension points kept open on purpose
- `Classifier` interface: add an embedding classifier later without changing routes.
- `LlmProvider` interface: swap Gemini for Anthropic, OpenAI or a local model.
- `cache.ts` has a `CacheStore` interface; `redisStore.ts` implements it for
  Upstash Redis without touching callers (serverless instances do not share memory).
- `core/similarity.ts` builds a term vector per page; a neural embedding model
  could produce that vector instead, behind the same ranking code.
- `contracts.ts` versioned with `schemaVersion` so fixtures can be regenerated safely.
