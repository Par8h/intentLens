# IntentLens: data contracts

Source of truth in code: `src/core/contracts.ts` (shared objects) and
`src/core/configSchemas.ts` (config files), both zod. This file must match them.
Bump `schemaVersion` when a field is added, removed or renamed, then run
`npm run fixtures`.

## Enums
```ts
type IntentStage = "none" | "inspiration" | "research" | "comparison" | "purchase_ready";
type SuitabilityTier = "low_risk" | "medium_risk" | "high_risk" | "blocked";
type Sentiment = "positive" | "neutral" | "negative";
type SignalSource = "fixture" | "heuristic" | "llm" | "domain_fallback";
type AuctionMode = "contextual" | "control";
```
Ordering used by filters: `low_risk < medium_risk < high_risk < blocked`;
`none < inspiration < research < comparison < purchase_ready`.

## SamplePage (data/sample-pages/*.json)
```ts
{
  id: string;                 // "goa-beach-stays"
  url: string;                // illustrative URL on an example domain
  title: string;
  publisher: string;          // fictional publisher name
  section: string;            // "travel"
  language: "en";
  body: string;               // original text, 200-600 words
  simulatedDailyImpressions: number;
  expected?: {                // optional labels for evaluating classifiers
    category: string; intent: IntentStage; suitability: SuitabilityTier;
  };
}
```

## ContextSignal (output of the pipeline; input to everything else)
```ts
{
  schemaVersion: 1;
  url: string;
  normalizedUrl: string;
  domain: string;
  title: string;
  language: string;
  summary: string;                                   // one sentence
  categories: { id: string; name: string; tier1: string; confidence: number }[]; // 1-3, confidence 0..1
  keywords: string[];                                // up to 12
  entities: { name: string; type: "place" | "brand" | "product" | "person" | "org" | "event" | "other" }[];
  sentiment: Sentiment;
  sentimentScore: number;                            // -1..1
  intent: { stage: IntentStage; confidence: number; rationale: string };
  suitability: { tier: SuitabilityTier; flags: string[]; rationale: string };
  sensitive: { isSensitive: boolean; categories: string[] };
  quality: { score: number; signals: string[] };     // 0..100
  source: SignalSource;
  fallbackReason?: string;                           // set when LLM was skipped or failed
  model?: string;
  processedAt: string;                               // ISO
  latencyMs: number;
  ttlSeconds: number;
}
```

## AnalyzeRequest (body of POST /api/analyze)
```ts
{ sampleId: string } | { url: string } | { text: string; title?: string }  // exactly one; title max 300 chars
```
Pasted text and extracted page text are limited to `app.json.maxTextChars`.
A blocked or malformed URL returns BAD_INPUT; an unreachable, oversized, non-HTML
or near-empty page returns FETCH_FAILED; too many live analyses return RATE_LIMITED.

## AnalyzeResponse (data of /api/analyze)
```ts
{ signal: ContextSignal; cache: "hit" | "miss"; latencyMs: number }
```

## Campaign (config/campaigns.json)
```ts
{
  id: string; advertiser: string; name: string; vertical: string;
  creative: { headline: string; body: string; cta: string };
  baseBidCpm: number;              // USD
  dailyBudget: number;
  dealIds?: string[];
  targeting: {
    categoriesInclude: string[];   // category ids or tier1 names; empty = any
    categoriesExclude: string[];
    intentStages: IntentStage[];   // empty = any
    maxSuitability: SuitabilityTier; // most risk this brand accepts
    keywordsInclude: string[];
    geo: string[];                 // ISO-3 country codes; empty = any
    avoidSensitive: boolean;
    domainsInclude?: string[];     // used by control mode (site-list targeting)
  };
}
```
`dealIds` must name seed deals from `config/deals.json`; the build fails with the
correct id if one is stale (deal ids are hashes of their rules).

## Auction config (config/auction.json)
```ts
{
  currency: "USD";
  floors: { default: number; byTier1: Record<string, number>; intentMultiplier: Record<IntentStage, number> };
  relevanceWeights: { category: number; intent: number; keywords: number; sentiment: number }; // sum 1
  relevance: {                     // sub-scores in 0..1
    categoryWhenAny: number;       // campaign has no categoriesInclude
    intentWhenAny: number;         // campaign has no intentStages
    keywordsWhenNone: number;      // campaign has no keywordsInclude
    sentimentScore: Record<Sentiment, number>;
  };
  bidFormula: { minMultiplier: number; maxMultiplier: number }; // bid = base * clamp(min + relevance, min, max) * intentModifier
  intentModifiers: Record<IntentStage, number>;
  negativeSentimentModifier: number;
  control: { bidMultiplier: number; floor: number };  // control = no page-level context
  dealPriority: boolean;
  tmaxMs: number;
  simulatedTimingsMs: { cacheLookup: number; auction: number };
  domainFallback: {                // signal for a URL with no cached or pre-computed signal (D-016)
    categoryId: string; confidence: number; intentStage: IntentStage;
    suitability: SuitabilityTier; sentiment: Sentiment; qualityScore: number; ttlSeconds: number;
  };
  bidRequest: { banner: { w: number; h: number }; devicetype: number; gdpr: 0 | 1;
                qualityBuckets: { high: number; medium: number } };  // min quality score per bucket
}
```
Relevance sub-scores: category = confidence of the best page category matching
`categoriesInclude`; intent = 1 when the page's stage is targeted; keywords = share
of `keywordsInclude` found (whole words, plural allowed) in the title, keywords and
entity names; sentiment = `sentimentScore[page sentiment]`.
Contextual floor = `floors.byTier1[top category tier1] ?? floors.default` x
`floors.intentMultiplier[stage]`, sent as `imp.bidfloor`. An open bid below it is
ineligible. A bid through a deal is judged against that deal's floor instead and,
with `dealPriority`, deal bids win over open bids.

Control mode rule: only campaigns with an empty `categoriesInclude` (run of network)
or whose `domainsInclude` lists the page domain may bid, at
`baseBidCpm * control.bidMultiplier`, against `control.floor`. Only geo is checked:
with no page context, suitability, exclusions and sensitivity cannot be.

## Deals config (config/deals.json)
```ts
{
  geoShare: Record<string, number>;   // ISO-3 -> share of page traffic; sum <= 1
  seedDeals: { name: string; rules: DealRules }[];
  similarity: {                       // "Find pages like this one" (D-020)
    textWeight: number; categoryWeight: number;   // relative weights, sum > 0
    maxResults: number; minScore: number;         // minScore 0..1
    minTermLength: number; sharedTermsShown: number;
    stopwords: string[];
  };
  brief: {                            // "Describe the audience" -> deal rules (D-021)
    maxChars: number;                 // longest brief accepted
    maxCategories: number;
    defaultMaxSuitability: "low_risk" | "medium_risk" | "high_risk";  // never "blocked"
    negationCues: string[];           // a clause starting with one adds no targeting
    ignoreKeywords: string[];         // taxonomy keywords too common in a brief
    tier1Aliases: Record<string, string[]>;   // tier1 -> words naming all of it
    intentPhrases: { stages: IntentStage[]; phrases: string[] }[];
    suitabilityPhrases: { tier: "low_risk" | "medium_risk" | "high_risk"; phrases: string[] }[];
    geoNames: Record<string, string[]>;       // ISO-3 (must be in geoShare) -> names
  };
}
```

`app.json` `cache.remote` holds `{ enabled: boolean; timeoutMs: number; keyPrefix: string }`
for the optional Upstash Redis store (D-020).

`taxonomy.json` has a `heuristic` block with the built-in classifier's tunables
(see D-012); `app.json` has `maxTextChars`, `fetch.allowedPorts`,
`fetch.minExtractedWords`, `llm.maxOutputTokens`, `llm.effort` and
`llm.fixturesPacingMs` (D-013).

Other config files (`app.json`, `taxonomy.json`, `experiment.json`) are validated
by schemas in `src/core/configSchemas.ts`; their shape is defined by the committed
JSON. `experiment.json` includes `controlCvrMultiplier` (control ignores intent)
and `minImpressions` / `maxImpressions` (bounds on N; the build checks
`min <= defaultImpressions <= max`).
Keys starting with `_` (such as `_note`) are documentation and must be allowed;
any other unknown key fails the build.

## BidRequest (OpenRTB 2.6 subset, built by core/bidRequest.ts)
```ts
{
  id: string; tmax: number;
  imp: { id: string; banner: { w: number; h: number }; bidfloor: number; bidfloorcur: "USD";
         pmp?: { private_auction: 0 | 1; deals: { id: string; bidfloor: number; at: 1 }[] } }[];
  site: { domain: string; page: string;            // page = normalised URL
          cattax?: number;                         // omitted until categories map to IAB codes
          cat?: string[]; pagecat?: string[];      // tier1s / category ids; contextual only
          content?: { title: string; keywords: string; language: string;  // contextual only
                      data: { name: "intentlens"; segment: { id: string; value?: string }[] }[] } };
  device: { devicetype: number; geo: { country: string } };
  regs: { gdpr: 0 | 1 };
}
```
Segments emitted: `intent:<stage>` (value = confidence), `suitability:<tier>`,
`sentiment:<value>`, `quality:<bucket>` (high/medium/low, thresholds in
`auction.json`). Control mode sends only `site.domain` and `site.page`, no `pmp`.
`id` is `req-` + a hash of normalised URL, mode and geo. No user object: the MVP
never models identity.

## AuctionResult
```ts
{
  requestId: string; mode: AuctionMode; floorCpm: number;
  candidates: {
    campaignId: string; advertiser: string; eligible: boolean;
    reasons: string[];              // e.g. "Excluded: suitability medium_risk above brand limit low_risk"
    relevance: number;              // 0..1 (0 in control mode)
    bidCpm: number; viaDeal?: string;
  }[];
  winner: { campaignId: string; bidCpm: number; viaDeal?: string } | null;
  clearingPriceCpm: number | null;  // first price = winning bid
  signalSource: SignalSource;
  timingsMs: { cacheLookup: number; auction: number };
}
```

## AuctionRequest (body of POST /api/auction)
```ts
({ sampleId: string } | { url: string } | { signal: ContextSignal })   // exactly one
  & { mode: AuctionMode; geo?: string }                                  // geo: ISO-3, default app.defaultGeo
```
The route never fetches or classifies (D-004). `sampleId` reads the fixture;
`url` reads the shared cache, then a sample's fixture, else builds the domain
fallback signal; `signal` is a client-held ContextSignal from the analyzer
(D-010). A non-http(s) URL returns BAD_INPUT; an unknown sample NOT_FOUND.

## AuctionResponse (data of /api/auction)
```ts
{
  bidRequest: BidRequest;
  result: AuctionResult;
  signalFrom: "fixture" | "cache" | "client" | "domain_fallback";
  signal: ContextSignal;                 // the signal the auction read
  winnerAd: { campaignId: string; advertiser: string; name: string;
              headline: string; body: string; cta: string } | null;
}
```
One mode per call; the Auction screen's "compare both" makes two calls.

## Deal
```ts
{
  id: string;                       // "IL-" + 8 uppercase hex chars (FNV-1a of canonical rules)
  name: string;
  rules: { categories: string[]; intentStages: IntentStage[]; maxSuitability: SuitabilityTier; geo: string[] };
  floorCpm: number;                 // max included tier1 floor x max included intent multiplier
  matchingPages: { sampleId: string; title: string; reason: string }[];
  estimatedDailyImpressions: number; // simulated: sum of matching pages' impressions x geo share
  pmpSnippet: object;               // what a DSP sees in imp.pmp
}
```

## DealRequest (body of POST /api/deals)
```ts
{ rules: DealRules; name?: string }   // strict; name at most 80 chars
```
Empty `categories`, `intentStages` or `geo` mean "any". Each category ref must be a
tier1 or a category id in `taxonomy.json`, else BAD_INPUT. Matching reads the
committed fixtures only (never the per-instance cache), so the same rules give the
same result on any instance.

## DealResponse (data of /api/deals)
```ts
{
  deal: Deal;
  excludedPages: { sampleId: string; title: string; reason: string }[];  // first failing rule
  seedDeal: { name: string; buyers: string[] } | null;  // set when the rules equal a seed deal;
                                                          // buyers = advertisers listing its id in dealIds
}
```

## ExperimentRequest (body of POST /api/experiment)
```ts
{ impressions: number; seed: number; geo?: string }   // strict; integers; seed 0..4294967295 (uint32)
```
`impressions` outside `experiment.json` `minImpressions..maxImpressions` returns
BAD_INPUT. `geo` defaults to `app.defaultGeo`. The response data is an
`ExperimentResult`. Pages are the committed fixtures, weighted by
`simulatedDailyImpressions`.

## ExperimentResult
```ts
{
  seed: number; impressions: number; simulated: true;
  arms: Record<"treatment" | "control", {
    impressions: number; filled: number; clicks: number; conversions: number;
    ctr: { value: number; ci95: [number, number] };   // clicks / filled, Wilson 95% CI
    cvr: { value: number; ci95: [number, number] };   // conversions / clicks, Wilson 95% CI
    ecpm: number;        // publisher revenue per 1000 impressions (unfilled count as 0)
    fillRate: number; coverage: number;  // coverage = share with a page-level signal
  }>;
  lift: { ctr: number | null; cvr: number | null; ecpm: number | null }; // relative, 0.18 = +18%; null if control is 0
  verdict: string;                                    // plain language, significance from a two-proportion z-test
}
```

## Health (data of GET /api/health)
```ts
{ status: "up"; llm: "configured" | "off"; cache: "memory" | "redis"; version: string }
```

## Post-MVP contracts (src/core/featureContracts.ts, D-020)
None of these changes ContextSignal, so `schemaVersion` stays 1.

### ExportRequest (body of POST /api/export)
```ts
{ signal: ContextSignal; geo?: string; impressions?: number; seed?: number }   // strict; defaults: app.defaultGeo, experiment.json
```

### RunExport (data of /api/export, also the downloaded file)
```ts
{
  kind: "intentlens-run"; exportVersion: 1; schemaVersion: 1; appVersion: string;
  exportedAt: string;            // ISO; the only field that differs between exports of the same inputs
  simulated: true; note: string; // the file carries its own "simulated" label
  inputs: { page: { url: string; title: string }; geo: string; impressions: number; seed: number };
  summary: {
    contextualClearingCpm: number | null; controlClearingCpm: number | null;
    contextualWinner: string | null; controlWinner: string | null;
    ctrLift: number | null; verdict: string;
  };
  signal: ContextSignal;
  auction: { contextual: AuctionResponse; control: AuctionResponse };
  experiment: ExperimentResult;
}
```

### CompareRequest / CompareResponse (POST /api/compare)
The request is the same union as `AnalyzeRequest`.
```ts
{
  heuristic: ContextSignal;                  // built-in classifier, run fresh
  llm: ContextSignal | null;                 // null when no LLM label exists or could be made
  llmFrom: "fixture" | "cache" | "live" | null;
  llmUnavailableReason: string | null;
  fields: { field: string; label: string; heuristic: string; llm: string; agree: boolean | null }[]; // agree null = list overlap
  agreement: { agreed: number; total: number } | null;   // single-value fields only
}
```
URL (other than a sample's own) and text count against the rate limit. The
route never writes the cache.

### SimilarPage (deal builder props, computed at build time)
```ts
{
  sampleId: string; title: string; score: number;   // 0..1, blended cosine
  sharedTerms: string[];
  topCategory: { id: string; name: string; tier1: string };
  suitability: SuitabilityTier; sensitive: boolean; intent: IntentStage;
}
```

### BriefRequest / BriefResponse (POST /api/brief, D-021)
```ts
// Request (strict). The pipeline rejects an empty brief or one over brief.maxChars.
{ brief: string }

// Response
{
  rules: DealRules;                  // canonical (sorted, de-duplicated)
  notes: string[];                   // one line per choice, quoting the words used
  recognised: boolean;               // false: nothing matched; the builder keeps its rules
  source: "llm" | "heuristic";
  model?: string;                    // set when source is "llm"
  fallbackReason?: string;           // set when source is "heuristic"
}
```

## API envelope (every route)
```ts
{ ok: true, data: T } | { ok: false, error: { code: "BAD_INPUT" | "FETCH_FAILED" | "RATE_LIMITED" | "NOT_FOUND" | "INTERNAL"; message: string } }
```
