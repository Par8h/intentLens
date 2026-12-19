# Decision log

Add new decisions at the top. Never delete one; mark it superseded.
Format: ID, date, decision, why, alternatives considered.

## D-021 (2026-12-20) Plain-language brief -> deal rules
- **It fills the deal builder, not a campaign.** The brief produces `DealRules`,
  the one targeting object a user can already edit in the UI (campaigns stay in
  `campaigns.json`). The form is filled and stays editable, so the AI proposes and
  the trader decides (automation vs control).
- **Same tiering as page labels (D-005).** The LLM reads the brief when
  configured; its answer schema allows only taxonomy ids, tier1s and `geoShare`
  codes, and never `blocked`, so an invented id fails parsing and falls back
  instead of building a deal that silently matches nothing. No key, tier off, rate
  limit or any failure -> the built-in parser, with the reason in the UI. Only
  LLM calls count against the analysis rate limit (separate counter, same
  numbers from `app.json`).
- **Built-in parser rules** (`core/briefRules.ts`, word lists in `deals.json`
  `brief`): category words are the taxonomy keywords (minus `ignoreKeywords` such
  as "over" and "final" that are common in briefs); a tier1 alias ("travel")
  adds the whole tier1 only when no sub-category of it was named; the brief is
  split at punctuation and before negation cues, and a clause that starts with one
  ("nothing near news") never adds targeting; words that match a suitability
  phrase are removed before categories are read, so "news is fine" does not
  target news; when risk phrases disagree the safer tier wins; with no risk
  phrase the limit is `defaultMaxSuitability` (low_risk), the cautious default.
- **A brief that matches nothing leaves the form alone** (`recognised: false`)
  rather than resetting it to "any category, any intent". Both tiers use the same
  test: a category, intent or country, or a stated risk preference (for the LLM:
  a limit other than the default). A brief that only states risk ("news is
  fine") changes the suitability limit and keeps the rest of the form.
- The deal name is cleared on apply, so the name comes from the new rules instead
  of the seed deal's name describing different rules.
- Alternatives: an LLM-only feature (rejected: must work with no key); excluding
  negated topics as categories (rejected: `DealRules` has no exclude list, and
  suitability already keeps risky pages out); a new screen (rejected: the deal
  builder is where the rules are checked and the deal ID appears).

## D-020 (2026-12-20) Backlog: similar pages, classifier comparison, run export, shared cache
- **No ContextSignal change.** New shapes live in `src/core/featureContracts.ts`,
  so `schemaVersion` stays 1 and the committed LLM fixtures (and every figure the
  Overview quotes) are untouched.
- **"Find pages like this one" is lexical, not a neural embedding.** A TF-IDF
  vector (IDF = ln(N/df), so words on every page drop out, plus a config stopword
  list) over page text, keywords and entities, blended with a confidence-weighted
  category vector, compared by cosine. Why: it must work with no API key, is
  deterministic, and with eight pages a neural model adds cost without showing
  more. The UI says so. Similarity is computed at build time in the deals page
  (fixtures and config only), so there is no route. Each match shows its
  suitability tier: Goa's nearest page is the medium-risk emergency-landing story,
  which makes the point that similar is not safe. Alternative: Gemini or
  Anthropic embeddings (rejected as default: key required; the term vector in
  `core/similarity.ts` is the seam where one would plug in).
- **Heuristic vs LLM comparison** (`POST /api/compare`) runs the heuristic fresh
  and takes the LLM side from, in order: the sample's fixture (labelled by an LLM
  when it carries `model`, D-015), a cached LLM label, a live call, or a reason.
  So it works on samples with no key. URL and text compares charge the rate limit
  like an analysis (a sample's own URL does not); the route never writes the
  cache, because a comparison is a look, not a label for the auction.
- **Run export** (`POST /api/export`) recomputes from the client's signal (D-010)
  rather than bundling whatever the browser last saw: the file is reproducible
  (same inputs, same file apart from `exportedAt`), works across instances, and
  carries `simulated: true` and a note, since it travels without the UI.
- **Shared cache on Upstash Redis, optional.** Supersedes D-003 in part: still no
  database to set up; with no env vars the app is unchanged. When
  `UPSTASH_REDIS_REST_URL`/`TOKEN` (or Vercel's `KV_REST_API_*`) are set,
  `sharedSignalCache()` becomes memory in front of Redis. REST over `fetch`, no
  SDK. Every failure (HTTP error, Redis error, timeout after
  `app.json` `cache.remote.timeoutMs`, a value failing `ContextSignalSchema`) is a
  miss, never a failed request. Keys carry the schema version.
- **Auction rule reworded** (CLAUDE.md rule 4, refines D-004): the auction still
  never fetches a page or calls a model; it may now make one bounded Redis GET
  after a memory miss. That single key-value read is what a real bid path does,
  and the timeout caps what it can add: `cache.remote.timeoutMs` is 50 ms and the
  build fails unless it is below `auction.tmaxMs`. On a remote hit `TieredStore`
  copies the label into local memory with the signal's full TTL (the remaining
  remote TTL is not known), so the auction now writes local memory, never Redis.
  Alternative: auction reads memory only
  (rejected: the shared store would then never help the auction across instances,
  which is the reason to have it).
- With Redis on, labels made from pasted text (summary, keywords, entities) are
  shared across instances and visitors until their TTL ends, keyed by a hash of
  the text. Acceptable for a demo with fictional or public text; DEPLOY.md says so.
- Similar pages show a "Sensitive topic" badge, and the add button says so,
  because the deal rules filter on suitability, not sensitivity.
- Not verified against a live Upstash database (no account in this project);
  tested against a fake REST endpoint, including failures and timeouts.

## D-019 (2026-12-20) Phase 7 hardening and handover
- One error boundary at the root (`src/app/error.tsx`) covers every page: it
  renders inside the root layout, so the nav and footer stay usable and the
  visitor gets "Try again" and a link to the overview. `global-error.tsx`
  handles a failing root layout; `not-found.tsx` lists the real screens.
  Per-route boundaries were not added: they would repeat the same component.
- `postJson` now tells apart the app's own error envelope (shown as sent) and a
  platform reply that is not JSON, such as a Vercel function timeout page: the
  latter is explained by HTTP status (timeout, too large, rate limited, not
  available, server problem) instead of a parser error.
- README rewritten for a reader of the repo: what it is, the five-minute demo,
  how to run and deploy, the three layers, and links to the docs.
- Handover checks, 2026-12-20: the full demo script passed on the deployed URL
  with the Gemini key (including a live URL labelled by the LLM in about 3 s), in
  a fresh tab at desktop size and at 375 px. The no-key run used a Vercel preview
  deployment of the same commit from a throwaway branch (`no-key-check`, deleted
  afterwards): the key is scoped to Production, so the preview reported
  `llm: "off"` while production kept its key. Previews sit behind Vercel
  Authentication, so the run went through a browser signed in to Vercel. Same
  figures, banner shown, and a pasted URL fell back to the built-in classifier
  with "AI tier not used: no LLM provider configured". This is the way to repeat
  a no-key check without touching production. A local production build with
  `.env.local` removed gave the same results.

## D-018 (2026-12-20) Phase 6 Overview, How it works, polish
- The demo-mode banner is a client component that asks `/api/health` at runtime.
  Pages are prerendered (D-008), so reading env during render would freeze the
  build's answer. It shows only when `llm` is `"off"`; if the health check fails,
  no banner is shown and each screen explains its own errors.
- The Overview quotes demo figures (clearing prices, winners, deal ID, reach, CTR
  lift) computed at build time by the same pipeline functions the screens use,
  over fixtures and config, and step 1's intent and suitability labels come from
  the Goa and airline fixtures. Editing config or regenerating fixtures cannot
  leave those figures stale, and a test checks every demo link names a real screen and sample.
- How it works reads every number it shows from config (tmax, simulated step
  times, fetch and LLM timeouts, TTLs by section, confidence threshold, rate
  limit). Tier costs are described qualitatively rather than with invented
  prices: labelling cost scales with distinct URLs, not impressions. D-004's
  "~100 ms" is the typical exchange limit; the demo's bid request uses
  `auction.tmaxMs` (200 ms), and the latency table's Total row says both.
- The architecture diagram is HTML boxes in two lanes that stack below `md`, not
  a wide SVG, so text stays readable at 375 px.
- One `PageHeader` component for every screen. Headings no longer skip levels
  (auction winner and timing headings are `h2`). Muted text uses `slate-500` or
  darker for contrast. A skip-to-content link was added.
- The scaffold favicon was replaced by `src/app/icon.svg` (a lens in the accent
  colour). `PlaceholderPage` and the nav `summary` field were removed as unused.
- Lighthouse 12 accessibility, production build, no env: 100 on all six pages,
  including the Analyzer and Auction with a sample loaded.

## D-017 (2026-12-19) Phase 5 Deals and Experiment screens
- `POST /api/deals` takes `DealRequestSchema` (`rules` + optional `name`) and
  returns `DealResponseSchema`: the `Deal`, every left-out sample page with the
  first rule it fails, and `seedDeal` (name and buying advertisers) when the
  rules equal a seed deal. Showing left-out pages makes the builder explain
  itself instead of silently dropping pages.
- Unknown category refs are rejected (BAD_INPUT): they would match nothing and
  look like a broken deal.
- Deals and the experiment read only committed fixtures (`fixturePages()`), never
  the per-instance cache, so "same seed, same numbers" holds across serverless
  instances and reloads.
- `POST /api/experiment` takes `{ impressions, seed, geo? }`. Seeds are uint32
  because mulberry32 reduces any seed to 32 bits; two different seeds that
  collide would otherwise give the same run. N is bounded by
  `experiment.json` `minImpressions` (1,000) and `maxImpressions` (200,000):
  the simulation is one loop per impression, and 200,000 runs in well under a
  second. The build checks min <= default <= max.
- Both routes are POST: under Cache Components a GET that reads no request data
  would be prerendered (D-008).
- The Experiment screen keeps N and seed in the URL (`?n=&seed=`), so a reload
  reruns the same simulation. It runs on submit, not per keystroke. The Deal
  builder re-runs on every rule change (250 ms debounce for the name field) and
  opens on the first seed deal, so demo step 4 shows `IL-F9EDE820`.
- `blocked` is not offered as a deal's suitability limit: `matchDeal` always
  excludes blocked pages.
- The chart is hand-written SVG (three panels, each on its own scale because the
  units differ; Wilson whiskers on CTR and CVR). No chart library was added.
- At the demo defaults (N = 20,000, seed 42) both arms record 0 conversions
  (48 clicks in all), so conversion lift shows "n/a" with the reason; CTR
  (+103%, z = 2.36) and eCPM (+219%) lifts are shown. Other seeds give 0 to 2
  conversions per arm. Decision: keep the realistic rates and explain on screen.
  The Verdict card always shows a note with the run's own conversion and click
  counts, saying that this is too few to test conversion rate and that a real
  holdout needs more traffic or a longer window. Raising the rates was rejected
  because it would make the model less believable, and picking a lucky default
  seed was rejected because it falls apart on the next seed. This follows from realistic rates in
  `experiment.json` (0.12% CTR, 2.5% CVR per click); raising N or the rates in
  config changes it, no code needed.

## D-016 (2026-12-19) Phase 4 Analyzer and Auction screens
- `/api/auction` takes exactly one of `sampleId`, `url` or a client-held
  `signal`, plus `mode` and an optional ISO-3 `geo`. One mode per call; the
  screen's "compare both" sends two requests in parallel. The response adds
  `signalFrom` (where the signal came from), the signal itself and the winner's
  creative, so the UI needs no campaign config of its own.
- The domain fallback signal (D-004, D-010) lives in `auction.json`
  `domainFallback`: `news.business` at confidence 0.1, intent `none`,
  `medium_risk`, neutral, quality 40, TTL 900 s. Deliberately vague and
  cautious, so brands with a `low_risk` limit stay off pages nobody has read.
  The build checks that its category exists.
- The auction path lives in `pipeline/pageAuction.ts`. It reads the same
  instance-wide cache as the analyzer (`sharedSignalCache`) but never writes it,
  never fetches and never classifies. A pasted URL that is unseen on this
  instance gets the fallback even if another instance analyzed it, which is the
  real-world behaviour and the reason the browser can send its own copy.
- The browser keeps the last analyzed signal in `sessionStorage`; the Auction
  screen offers it as "Last analyzed".
- `tests/pipeline/demoAuction.test.ts` now goes through `runPageAuction`, so the
  locked $4.77 / $0.98 figures cover the route's own path.
- UI logic that can be tested in node (formatters, JSON line highlighting) sits
  in plain `.ts` files under `src/components/`; no DOM test environment was added.
- Under Cache Components, `useSearchParams` deep links (`/analyze?sample=`,
  `/auction?sample=`, `/auction?page=last`) sit inside `<Suspense>`. Fetch results
  are stored with the request they answer, so "busy" is derived rather than set
  inside an effect (the React hooks lint rule forbids that).

## D-015 (2026-12-19) Committed fixtures now carry Gemini labels
`npm run fixtures` was run with `gemini-3.5-flash-lite`. Against the samples'
`expected` labels: tier1 7/8, intent 8/8, suitability 8/8 (heuristic: 8/8,
7/8, 8/8). The miss is the airline emergency-landing page, now
`travel.air` (0.95) ahead of `news.incidents` (0.80); suitability stays
`medium_risk`, so in contextual mode only Brightwire News may bid and travel
brands are still kept off it. The diabetes page is now `research`, fixing the
heuristic's one intent miss.
- Supersedes D-012's figure: on the Goa fixture, contextual mode now clears at
  $4.77 (Coastline Stays via `IL-F9EDE820`); control still clears at $0.98
  (FizzUp). `tests/pipeline/demoAuction.test.ts` locks both.
- The heuristic-drift test in `tests/pipeline/samples.test.ts` skips LLM
  fixtures by design; the heuristic classifier stays covered by
  `heuristicEval.test.ts` on the sample text.
- Regenerating with a key rewrites every fixture (LLM output varies), so do it
  deliberately and update the locked figures in the same commit.

## D-014 (2026-12-19) Gemini moves to the Interactions API
Supersedes the Gemini part of D-013. During the keyed check, a newly created
API key got an empty HTTP 404 from `models/{id}:generateContent` for every
model, while `POST /v1beta/interactions` (header `Api-Revision: 2026-05-20`)
worked. Google's text-generation docs now use only the Interactions API. The
provider sends `model`, `input` (the prompt), `store: false`,
`response_format: {type: "text", mime_type: "application/json", schema}` and
`generation_config.max_output_tokens`. It reads the text from `steps[]` of type
`model_output`, treats `status: "incomplete"` as truncated and any other status
except `completed` as a refusal. Thought steps can come first and are skipped.
- `gemini-2.5-flash` is "no longer available to new users"; Google suggests
  `gemini-3.5-flash-lite`, which returned the full schema in about 1.6 s.
- Provider error responses now add Google's or Anthropic's own
  `error.message` (cut to 160 characters) to `fallbackReason`, so a retired
  model or a rejected request explains itself.
Alternative: keep `generateContent` (rejected: it fails for new keys).

## D-013 (2026-12-19) Phase 3 live URLs and the AI tier
- `fetchPage` uses `node:http`/`node:https`, not global `fetch`, so the SSRF
  check runs inside the socket's own DNS lookup: the address checked is the
  address connected to, which closes the DNS-rebinding gap of
  check-then-fetch. Every resolved address must be public. IP literals (which
  skip `lookup`), `localhost`, credentials in the URL and ports other than
  `app.json fetch.allowedPorts` (80, 443) are refused up front. Redirects are
  followed by hand, re-checked on each hop, under one deadline for the chain.
  The byte cap counts decompressed bytes. Only text/html and xhtml are read.
- Blocked or malformed URLs return BAD_INPUT; unreachable, slow, oversized,
  non-HTML or near-empty pages return FETCH_FAILED. "Near-empty" is fewer than
  `fetch.minExtractedWords` (80) after Readability, then a body-text fallback.
- The LLM is asked for a smaller schema than ContextSignal (summary,
  categories, keywords, entities, sentiment, intent, suitability). Category ids
  are an enum built from `taxonomy.json`; names and tier1s are filled in from
  the taxonomy, so the model can never invent an id that targeting would miss.
  Numeric bounds are clamped after parsing rather than sent, because
  structured-output modes reject some JSON Schema keywords.
- Merge rules: identity fields from the input; quality and language from the
  heuristic; `sensitive` recomputed from the final categories; `ttlSeconds`
  from the final top tier1; `source: "llm"`, `model` = provider model id. The
  heuristic's one-tier raise for low confidence is not applied to LLM labels.
- Fallback reasons: `"no LLM provider configured"`, `"LLM tier turned off in
  config/app.json"`, or `"<provider> labels unavailable (<why>); used the
  built-in classifier"`. They never contain key material.
- Anthropic REST sends `anthropic-version: 2026-10-21` with
  `output_config.format` (json_schema) and no sampling parameters; the text
  block is found by type because thinking blocks can come first. Gemini sends
  the key in `x-goog-api-key` (never the URL) with
  `responseMimeType: application/json` and `responseJsonSchema`.
  `app.json llm` adds `maxOutputTokens` (8000: thinking tokens count against
  it on current Claude models) and `effort` (`"low"`, sent to Anthropic only;
  `null` leaves it out for models that reject it).
- The rate limit (fixed window, D-010) counts cache misses for URLs and pasted
  text, since both may spend LLM quota; sample ids, fixtures and cache hits are
  free. It is in memory, so each serverless instance counts separately: enough
  to keep a demo inside free quotas, not an abuse control. The client is the
  first `x-forwarded-for` entry.
- Pasting a sample page's illustrative URL serves its fixture (lookup by
  normalised URL), so the demo URLs never trigger a real fetch.
- The provider is injected through `ClassifyContext`; only `defaultDeps` and
  the fixtures script read env, so tests never call a real API. The fixtures
  script loads `.env.local` with `@next/env`, waits `llm.fixturesPacingMs`
  between LLM calls (free-tier quotas), and classifies every sample before
  writing: if any LLM call fails, nothing is written. LLM output varies between
  runs, so D-012's "reruns leave no diff" holds for heuristic fixtures only.
  LLM fixtures will change the locked figures in
  `tests/pipeline/demoAuction.test.ts`; update them, and supersede D-012's
  $4.66 here, in the same commit.

## D-012 (2026-12-19) Phase 2 pipeline choices
- Sample pages and fixtures reach the app through a generated module of static
  JSON imports (`src/pipeline/generated/registry.ts`, written by `npm run
  fixtures`), not a runtime `fs` read. A serverless bundle then cannot miss the
  files. Adding a sample is still data only: add the JSON, run `npm run fixtures`.
  A test fails if the registry and `data/sample-pages/` drift apart.
- Heuristic tunables live in a new `taxonomy.json` `heuristic` block (title
  weight, category share and saturation, fallback category, intent minimum hits
  and stage weights, sentiment smoothing and cut-offs, keyword/entity limits,
  stopwords, place prepositions) plus `qualityRules.baseScore`/`lengthPoints`.
  `app.json` gains `maxTextChars` for pasted text. Intent confidence reuses
  `shareWeight`; `noIntentConfidence*` and `qualityRules.shortBelowWords` keep
  the remaining thresholds out of code.
- Category confidence = `shareWeight` x share of all keyword hits + (1 -
  `shareWeight`) x min(1, hits / `categorySaturationHits`). Share alone would
  make one stray hit look certain; hits alone would ignore competing topics.
- Text with no keyword hits gets `fallbackCategoryId` (`news.business`) at
  `fallbackConfidence` 0.1. That is below `lowConfidenceThreshold`, so the page
  is also raised one suitability tier and the UI shows how weak the label is.
  Alternative: reject such text with BAD_INPUT (rejected: unhelpful for a demo).
- Risk-term exemptions use the page's top tier1. Sensitivity never changes the
  suitability tier: a diabetes meal page is sensitive (no personalised targeting)
  yet safe for brands.
- Entities are capitalised phrases that do not start a sentence; one after a
  place preposition ("in Hyderabad") is typed `place`, the rest `other`.
- Fixtures are stored as `source: "fixture"`, `model: "heuristic"` (D-010). The
  script keeps a fixture file untouched when only `processedAt`/`latencyMs` would
  change, so reruns leave no diff. A test fails if a heuristic fixture no longer
  matches the current heuristic.
- A fixture hit is reported as `cache: "hit"` (tier 0). An invalid or outdated
  fixture falls back to the heuristic with `cache: "miss"`.
- `POST /api/analyze` takes `AnalyzeRequestSchema` (added to contracts): exactly
  one of `sampleId`, `url` or `text` (+ optional `title`). `url` returns BAD_INPUT
  until Phase 3. `export const maxDuration = 20` builds under Cache Components.
- On the committed Goa fixture, contextual mode clears at $4.66 (Coastline Stays
  via `IL-F9EDE820`), not D-011's $4.60, which came from a hand-made test signal
  with lower relevance; this supersedes that figure. Control still clears at
  $0.98 (FizzUp). `tests/pipeline/demoAuction.test.ts` locks both.
- Heuristic result on the 8 samples: tier1 8/8, suitability 8/8, intent 7/8 (the
  diabetes page reads as inspiration because "ideas" is in its title).

## D-011 (2026-12-19) Phase 1 core choices
- Config schemas live in `src/core/configSchemas.ts`, not `src/lib`, because core
  functions take config as typed arguments and core must not import app plumbing.
  `lib/config.ts` still does the loading.
- Phrase matching allows a plain plural (`stay` matches `stays`, `box` matches
  `boxes`) on top of the word boundaries from D-010. Without it, campaign keywords
  missed obvious matches.
- Experiment verdict: significance comes from a pooled two-proportion z-test at 95%.
  "Wilson CIs do not overlap" is much stricter and called a z = 2.2 CTR lift noise
  at the demo's default size. Wilson CIs are still shown per arm.
- Experiment lift is `null` (not 0) when control's value is 0, since relative lift is
  undefined there. The verdict says so in words.
- Control-arm conversion uses `experiment.controlCvrMultiplier` (1.0): control ads
  ignore intent. Treatment uses `cvrLiftPerIntent` for the page's stage.
- A bid that reaches a deal but not its floor drops to the open auction. An open bid
  under `imp.bidfloor` is marked ineligible with the reason, so the UI can show it.
- The seed deal "Travel intent, low risk (India)" is `IL-F9EDE820`, used by
  Coastline Stays. On the Goa page, contextual mode clears at $4.60 through the
  deal; control clears at $0.98 (FizzUp, run of network).

## D-010 (2026-12-19) Spec clarifications from the kickoff review
The kickoff review found gaps and contradictions in the specs. These defaults were
approved; later phases implement them.
- Bid request: `site.cattax` becomes optional and is left out while every `iabCode`
  is null. `cat`/`pagecat` carry internal ids; the signal itself travels in
  `content.data` segments. (DATA_CONTRACTS is updated in Phase 1.)
- Experiment: 95% CIs on CTR and CVR only (Wilson), as the contract says. The PRD
  wording follows the contract.
- `/api/analyze` returns `{ signal, cache: "hit" | "miss", latencyMs }` (added to
  DATA_CONTRACTS in Phase 1).
- Rate limit: a fixed window (`rateLimit.windowSeconds`/`maxLiveAnalyses`), not a
  token bucket.
- The "~10 s" analyze target is typical, not worst case (6 s fetch + 8 s LLM);
  `/api/analyze` sets `maxDuration` explicitly.
- Control mode applies only geo and run-of-network/site-list eligibility, because
  without page context it cannot check suitability, excludes or sensitivity. Its bid
  request has no `cat`/`content.data` context.
- A fixed seed deal (Coastline Stays on travel intent) exercises `dealPriority`.
  Deals made in the builder appear in the `pmp` snippet only.
- Deal floor = highest tier1 floor among included categories x highest included
  intent multiplier. Reach = sum of matching pages' `simulatedDailyImpressions` x a
  geo share from config. The deal ID hash is FNV-1a over canonical rule JSON, in
  pure TS.
- Relevance sub-scores, quality buckets, sentiment cut-offs and the domain fallback
  signal are config values, not code. Low confidence (below
  `lowConfidenceThreshold`) raises suitability one tier, never to `blocked`.
- Keyword and cue matching uses word boundaries; padded cues such as `" vs "`
  match as literal phrases.
- Pasted text gets `url: "text:<hash>"` and `domain: "(pasted text)"`.
- Served fixtures keep `source: "fixture"`; `model` records what produced them
  (`"heuristic"` or the LLM model id).
- Cache TTL uses the sample's section, otherwise the top tier1, otherwise `default`.
- `/api/auction` may receive a client-held, validated `signal`, because serverless
  instances do not share the in-memory cache. The auction still never classifies.
- Experiment: each impression draws a page weighted by `simulatedDailyImpressions`
  and runs the real auction in each arm. CTR = baseCtr x (1 + ctrLiftPerRelevance x
  relevance), with control using `controlAssumedRelevance`. `noise` is a
  multiplicative jitter per impression.
- `/api/health` reports `llm: "configured"` only when `llmEnabled` is true and
  `LLM_PROVIDER` names a provider whose key and model are both set.
- The deal demo uses intent `research, comparison, purchase_ready`, so the Goa page
  (comparison) matches.

## D-009 (2026-12-19) Toolchain pins for a clean install on Node 20+
- ESLint 9, not the scaffold's ESLint 10: plugins under `eslint-config-next` 16.5
  accept ESLint up to 9 only.
- vitest 4.1 with vite 7: vitest 5 needs Node 22.12+, which conflicts with
  `engines.node >=20`.
- `.npmrc` sets `legacy-peer-deps=true`. npm 10 crashes ("reading 'edgesOut'")
  while it walks vite/vitest optional peer chains. All needed peers (eslint, vite)
  are direct dependencies, and `npm ls` reports nothing missing.
- Tailwind v4: design tokens (accent colour, fonts) live in `@theme` in
  `src/app/globals.css`; there is no `tailwind.config.ts`. Lint runs `eslint .`
  (Next 16 removed `next lint`).
- System font stack, not `next/font/google`, so the build needs no network.
- `LayoutProps` is not used: it is generated during `next build`, so `npm run
  typecheck` on a fresh clone would fail. Layout props are typed explicitly.
Revisit: when `eslint-config-next` supports ESLint 10, or when the project moves
to Node 22.12+ (vitest 5).

## D-008 (2026-12-19) Cache Components on; no `runtime` export
Next 16.5's scaffold enables `cacheComponents`. It runs everything on Node.js
(which page fetching needs) and rejects any `export const runtime`, including
`"nodejs"`. API routes therefore omit the export; Node is guaranteed by the flag.
This replaces the advice in DEPLOY.md to keep `runtime = "nodejs"`. Side effect:
a GET handler that reads no request data is prerendered at build time, so
handlers that must reflect runtime state (such as `/api/health` reading env) call
`await connection()` first. Alternative: turn `cacheComponents` off and keep the
`runtime` export (rejected: it goes against the framework default for no gain).

## D-007 (2026-12-19) Simulated metrics, clearly labelled
Experiment numbers come from a seeded model in `config/experiment.json`, not real
traffic. Why: no real traffic exists; honesty matters more than realism. The
model makes lift depend on relevance so the mechanism is visible.

## D-006 (2026-12-19) SSRF guard on live URL fetch
Users can paste any URL, so the server must refuse private, loopback, link-local
and cloud-metadata addresses and re-check after redirects. Why: a public demo
that fetches arbitrary URLs is otherwise an open proxy into its host network.

## D-005 (2026-12-19) Heuristic baseline always runs; LLM is an enrichment tier
Why: the demo must work with no key, within free quotas, and survive timeouts.
Mirrors the production idea of cheap models for the long tail and LLMs for
high-value pages. Alternative: LLM only (fragile, costly).

## D-004 (2026-12-19) Auction path reads only pre-computed signals
Refined by D-020: the read may include one bounded Redis GET when the shared cache is configured.
Why: real auctions allow ~100 ms; classification cannot happen at bid time.
Unseen URLs get a domain-level fallback signal. Alternative: classify on demand
in the auction (unrealistic, and it would hide the key design point).

## D-003 (2026-12-19) No database; JSON config and committed fixtures
Partly superseded by D-020: an optional Upstash Redis label cache, off unless its env vars are set.
Why: zero setup, free hosting, easy edits by a PM. Alternative: Postgres or
Redis (adds accounts, secrets and failure modes with no demo benefit).

## D-002 (2026-12-19) Vercel Hobby as host
Why: free, native Next.js, deploy on push, preview URLs per branch. Replit's free
tier is closed to new accounts and its free published app expires after 30 days.

## D-001 (2026-12-19) Next.js + TypeScript + zod in one repo
Why: one language for UI and API, schemas shared between client and server, the
best-supported stack for both Claude Code and Vercel. Alternative: Python
backend + React frontend (two deploys, two languages).
