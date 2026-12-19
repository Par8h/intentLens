import { z } from "zod";

// Source of truth for shared shapes; docs/DATA_CONTRACTS.md must match this file.
// Bump SCHEMA_VERSION when a ContextSignal field changes, then run `npm run fixtures`.
export const SCHEMA_VERSION = 1;

// Enum order matters: filters compare positions (low_risk < ... < blocked).
export const IntentStageSchema = z.enum(["none", "inspiration", "research", "comparison", "purchase_ready"]);
export type IntentStage = z.infer<typeof IntentStageSchema>;

export const SuitabilityTierSchema = z.enum(["low_risk", "medium_risk", "high_risk", "blocked"]);
export type SuitabilityTier = z.infer<typeof SuitabilityTierSchema>;

export const SentimentSchema = z.enum(["positive", "neutral", "negative"]);
export type Sentiment = z.infer<typeof SentimentSchema>;

export const SignalSourceSchema = z.enum(["fixture", "heuristic", "llm", "domain_fallback"]);
export type SignalSource = z.infer<typeof SignalSourceSchema>;

export const AuctionModeSchema = z.enum(["contextual", "control"]);
export type AuctionMode = z.infer<typeof AuctionModeSchema>;

export const ErrorCodeSchema = z.enum(["BAD_INPUT", "FETCH_FAILED", "RATE_LIMITED", "NOT_FOUND", "INTERNAL"]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

const unit = z.number().min(0).max(1);
const iso3 = z.string().regex(/^[A-Z]{3}$/);

export const SamplePageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  url: z.url(),
  title: z.string().min(1),
  publisher: z.string().min(1),
  section: z.string().min(1),
  language: z.literal("en"),
  body: z.string().min(1),
  simulatedDailyImpressions: z.number().int().positive(),
  expected: z
    .object({ category: z.string(), intent: IntentStageSchema, suitability: SuitabilityTierSchema })
    .optional(),
});
export type SamplePage = z.infer<typeof SamplePageSchema>;

export const SignalCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  tier1: z.string(),
  confidence: unit,
});
export type SignalCategory = z.infer<typeof SignalCategorySchema>;

export const EntitySchema = z.object({
  name: z.string().min(1),
  type: z.enum(["place", "brand", "product", "person", "org", "event", "other"]),
});

export const ContextSignalSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  url: z.string().min(1),
  normalizedUrl: z.string().min(1),
  domain: z.string().min(1),
  title: z.string(),
  language: z.string(),
  summary: z.string(),
  categories: z.array(SignalCategorySchema).min(1).max(3),
  keywords: z.array(z.string()).max(12),
  entities: z.array(EntitySchema),
  sentiment: SentimentSchema,
  sentimentScore: z.number().min(-1).max(1),
  intent: z.object({ stage: IntentStageSchema, confidence: unit, rationale: z.string() }),
  suitability: z.object({ tier: SuitabilityTierSchema, flags: z.array(z.string()), rationale: z.string() }),
  sensitive: z.object({ isSensitive: z.boolean(), categories: z.array(z.string()) }),
  quality: z.object({ score: z.number().min(0).max(100), signals: z.array(z.string()) }),
  source: SignalSourceSchema,
  fallbackReason: z.string().optional(),
  model: z.string().optional(),
  processedAt: z.iso.datetime(),
  latencyMs: z.number().min(0),
  ttlSeconds: z.number().int().positive(),
});
export type ContextSignal = z.infer<typeof ContextSignalSchema>;

// Body of POST /api/analyze: exactly one way of naming the page. `url` is part
// of the contract now; the route accepts it from Phase 3 (live fetching).
export const AnalyzeRequestSchema = z.union([
  z.strictObject({ sampleId: z.string().min(1) }),
  z.strictObject({ url: z.string().min(1) }),
  z.strictObject({ text: z.string(), title: z.string().max(300).optional() }),
]);
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const AnalyzeResponseSchema = z.object({
  signal: ContextSignalSchema,
  cache: z.enum(["hit", "miss"]),
  latencyMs: z.number().min(0),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

const PmpSchema = z.object({
  private_auction: z.union([z.literal(0), z.literal(1)]),
  deals: z.array(z.object({ id: z.string(), bidfloor: z.number(), at: z.literal(1) })),
});
export type Pmp = z.infer<typeof PmpSchema>;

// Control mode sends no page context, so cat/pagecat/content are optional.
// cattax is sent only once categories map to official IAB codes (D-010).
export const BidRequestSchema = z.object({
  id: z.string(),
  tmax: z.number().int().positive(),
  imp: z
    .array(
      z.object({
        id: z.string(),
        banner: z.object({ w: z.number().int(), h: z.number().int() }),
        bidfloor: z.number().min(0),
        bidfloorcur: z.literal("USD"),
        pmp: PmpSchema.optional(),
      }),
    )
    .min(1),
  site: z.object({
    domain: z.string(),
    page: z.string(),
    cattax: z.number().int().optional(),
    cat: z.array(z.string()).optional(),
    pagecat: z.array(z.string()).optional(),
    content: z
      .object({
        title: z.string(),
        keywords: z.string(),
        language: z.string(),
        data: z.array(
          z.object({
            name: z.literal("intentlens"),
            segment: z.array(z.object({ id: z.string(), value: z.string().optional() })),
          }),
        ),
      })
      .optional(),
  }),
  device: z.object({ devicetype: z.number().int(), geo: z.object({ country: iso3 }) }),
  regs: z.object({ gdpr: z.union([z.literal(0), z.literal(1)]) }),
});
export type BidRequest = z.infer<typeof BidRequestSchema>;

export const CandidateSchema = z.object({
  campaignId: z.string(),
  advertiser: z.string(),
  eligible: z.boolean(),
  reasons: z.array(z.string()),
  relevance: unit,
  bidCpm: z.number().min(0),
  viaDeal: z.string().optional(),
});
export type Candidate = z.infer<typeof CandidateSchema>;

export const AuctionResultSchema = z.object({
  requestId: z.string(),
  mode: AuctionModeSchema,
  floorCpm: z.number().min(0),
  candidates: z.array(CandidateSchema),
  winner: z.object({ campaignId: z.string(), bidCpm: z.number(), viaDeal: z.string().optional() }).nullable(),
  clearingPriceCpm: z.number().nullable(),
  signalSource: SignalSourceSchema,
  timingsMs: z.object({ cacheLookup: z.number(), auction: z.number() }),
});
export type AuctionResult = z.infer<typeof AuctionResultSchema>;

// Body of POST /api/auction: exactly one way of naming the page, plus mode and
// geo. `signal` is a client-held ContextSignal (D-010): serverless instances do
// not share the in-memory cache, so the browser may send back what it analyzed.
const auctionOptions = { mode: AuctionModeSchema, geo: iso3.optional() };
export const AuctionRequestSchema = z.union([
  z.strictObject({ sampleId: z.string().min(1), ...auctionOptions }),
  z.strictObject({ url: z.string().min(1), ...auctionOptions }),
  z.strictObject({ signal: ContextSignalSchema, ...auctionOptions }),
]);
export type AuctionRequest = z.infer<typeof AuctionRequestSchema>;

export const SignalOriginSchema = z.enum(["fixture", "cache", "client", "domain_fallback"]);
export type SignalOrigin = z.infer<typeof SignalOriginSchema>;

export const AdCreativeSchema = z.object({
  campaignId: z.string(),
  advertiser: z.string(),
  name: z.string(),
  headline: z.string(),
  body: z.string(),
  cta: z.string(),
});
export type AdCreative = z.infer<typeof AdCreativeSchema>;

export const AuctionResponseSchema = z.object({
  bidRequest: BidRequestSchema,
  result: AuctionResultSchema,
  // Where the auction found the signal; it never classifies (D-004).
  signalFrom: SignalOriginSchema,
  signal: ContextSignalSchema,
  winnerAd: AdCreativeSchema.nullable(),
});
export type AuctionResponse = z.infer<typeof AuctionResponseSchema>;

export const DealRulesSchema = z.object({
  categories: z.array(z.string()),
  intentStages: z.array(IntentStageSchema),
  maxSuitability: SuitabilityTierSchema,
  geo: z.array(iso3),
});
export type DealRules = z.infer<typeof DealRulesSchema>;

export const DealSchema = z.object({
  id: z.string().regex(/^IL-[0-9A-F]{8}$/),
  name: z.string(),
  rules: DealRulesSchema,
  floorCpm: z.number().positive(),
  matchingPages: z.array(z.object({ sampleId: z.string(), title: z.string(), reason: z.string() })),
  estimatedDailyImpressions: z.number().int().min(0),
  pmpSnippet: PmpSchema,
});
export type Deal = z.infer<typeof DealSchema>;

// Body of POST /api/deals. Empty lists mean "any"; categories are tier1 ids or
// full category ids from taxonomy.json (unknown refs are rejected by the route).
export const DealRequestSchema = z.strictObject({
  rules: DealRulesSchema,
  name: z.string().max(80).optional(),
});
export type DealRequest = z.infer<typeof DealRequestSchema>;

// Data of /api/deals: the deal plus the sample pages it leaves out, so the
// builder can say why a page is missing rather than just hiding it.
export const DealResponseSchema = z.object({
  deal: DealSchema,
  excludedPages: z.array(z.object({ sampleId: z.string(), title: z.string(), reason: z.string() })),
  // Set when the rules equal a seed deal in deals.json: only seed deals enter the auction (D-010).
  seedDeal: z.object({ name: z.string(), buyers: z.array(z.string()) }).nullable(),
});
export type DealResponse = z.infer<typeof DealResponseSchema>;

const RateSchema = z.object({ value: unit, ci95: z.tuple([unit, unit]) });

const ArmSchema = z.object({
  impressions: z.number().int().min(0),
  filled: z.number().int().min(0),
  clicks: z.number().int().min(0),
  conversions: z.number().int().min(0),
  ctr: RateSchema,
  cvr: RateSchema,
  ecpm: z.number().min(0),
  fillRate: unit,
  coverage: unit,
});
export type ArmResult = z.infer<typeof ArmSchema>;

export const ExperimentResultSchema = z.object({
  seed: z.number().int(),
  impressions: z.number().int().positive(),
  simulated: z.literal(true),
  arms: z.object({ treatment: ArmSchema, control: ArmSchema }),
  // null when control's value is 0, because relative lift is undefined there.
  lift: z.object({ ctr: z.number().nullable(), cvr: z.number().nullable(), ecpm: z.number().nullable() }),
  verdict: z.string(),
});
export type ExperimentResult = z.infer<typeof ExperimentResultSchema>;

// Body of POST /api/experiment. The upper bound on impressions comes from
// experiment.json (maxImpressions) and is checked by the pipeline, not here.
// Seeds are uint32 because mulberry32 reduces any seed to 32 bits.
export const ExperimentRequestSchema = z.strictObject({
  impressions: z.number().int().positive(),
  seed: z.number().int().min(0).max(4294967295),
  geo: iso3.optional(),
});
export type ExperimentRequest = z.infer<typeof ExperimentRequestSchema>;

export const HealthSchema = z.object({
  status: z.literal("up"),
  llm: z.enum(["configured", "off"]),
  // "redis" when the shared Upstash store is configured (D-020).
  cache: z.enum(["memory", "redis"]),
  version: z.string().min(1),
});
export type Health = z.infer<typeof HealthSchema>;

export function apiEnvelope<T extends z.ZodType>(data: T) {
  return z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), data }),
    z.object({ ok: z.literal(false), error: z.object({ code: ErrorCodeSchema, message: z.string() }) }),
  ]);
}
