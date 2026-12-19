# IntentLens: data contracts

Source of truth in code: `src/core/contracts.ts` (zod). This file must match it.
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

## Auction config (config/auction.json)
```ts
{
  currency: "USD";
  floors: { default: number; byTier1: Record<string, number>; intentMultiplier: Record<IntentStage, number> };
  relevanceWeights: { category: number; intent: number; keywords: number; sentiment: number }; // sum 1
  bidFormula: { minMultiplier: number; maxMultiplier: number }; // bid = base * clamp(min + relevance, min, max) * intentModifier
  intentModifiers: Record<IntentStage, number>;
  negativeSentimentModifier: number;
  control: { bidMultiplier: number; floor: number };  // control = no page-level context
  dealPriority: boolean;
  tmaxMs: number;
  simulatedTimingsMs: { cacheLookup: number; auction: number };
}
```
Control mode rule: only campaigns with an empty `categoriesInclude` (run of network)
or whose `domainsInclude` lists the page domain may bid, at
`baseBidCpm * control.bidMultiplier`, against `control.floor`.

Other config files (`app.json`, `taxonomy.json`, `experiment.json`) are validated
by schemas in `src/lib/config.ts`; their shape is defined by the committed JSON.
Keys starting with `_` (such as `_note`) are documentation and must be allowed.

## BidRequest (OpenRTB 2.6 subset, built by core/bidRequest.ts)
```ts
{
  id: string; tmax: number;
  imp: { id: string; banner: { w: number; h: number }; bidfloor: number; bidfloorcur: "USD";
         pmp?: { private_auction: 0 | 1; deals: { id: string; bidfloor: number; at: 1 }[] } }[];
  site: { domain: string; page: string; cattax: number; cat: string[]; pagecat: string[];
          content: { title: string; keywords: string; language: string;
                     data: { name: "intentlens"; segment: { id: string; value?: string }[] }[] } };
  device: { devicetype: number; geo: { country: string } };
  regs: { gdpr: 0 | 1 };
}
```
Segments emitted: `intent:<stage>`, `suitability:<tier>`, `sentiment:<value>`,
`quality:<bucket>` (high/medium/low). No user object: the MVP never models identity.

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

## Deal
```ts
{
  id: string;                       // "IL-" + 8-char hash of normalised rules
  name: string;
  rules: { categories: string[]; intentStages: IntentStage[]; maxSuitability: SuitabilityTier; geo: string[] };
  floorCpm: number;
  matchingPages: { sampleId: string; title: string; reason: string }[];
  estimatedDailyImpressions: number; // simulated
  pmpSnippet: object;               // what a DSP sees in imp.pmp
}
```

## ExperimentResult
```ts
{
  seed: number; impressions: number; simulated: true;
  arms: Record<"treatment" | "control", {
    impressions: number; filled: number; clicks: number; conversions: number;
    ctr: { value: number; ci95: [number, number] };
    cvr: { value: number; ci95: [number, number] };
    ecpm: number; fillRate: number; coverage: number;
  }>;
  lift: { ctr: number; cvr: number; ecpm: number };   // relative, e.g. 0.18 = +18%
  verdict: string;                                    // plain language
}
```

## API envelope (every route)
```ts
{ ok: true, data: T } | { ok: false, error: { code: "BAD_INPUT" | "FETCH_FAILED" | "RATE_LIMITED" | "NOT_FOUND" | "INTERNAL"; message: string } }
```
