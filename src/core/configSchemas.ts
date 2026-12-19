import { z } from "zod";
import { DealRulesSchema, IntentStageSchema, SentimentSchema, SuitabilityTierSchema } from "./contracts";

/**
 * An object schema for committed JSON config. Keys starting with "_" are
 * documentation and pass through; any other unknown key is rejected, so a typo
 * such as "baseBidCPM" fails the build instead of being silently ignored.
 */
export function configObject<T extends z.ZodRawShape>(shape: T) {
  return z
    .object(shape)
    .catchall(z.unknown())
    .superRefine((value, ctx) => {
      for (const key of Object.keys(value)) {
        if (!(key in shape) && !key.startsWith("_")) {
          ctx.addIssue({ code: "custom", message: `Unknown key "${key}"`, path: [key] });
        }
      }
    });
}

const positiveInt = z.number().int().positive();
const unit = z.number().min(0).max(1);
const iso3 = z.string().regex(/^[A-Z]{3}$/, "Use an ISO-3 country code such as IND");

// Blocked pages never enter a deal, so a brief can ask for at most high_risk.
export const BriefSuitabilitySchema = SuitabilityTierSchema.exclude(["blocked"]);

export const AppConfigSchema = configObject({
  llmEnabled: z.boolean(),
  allowLiveFetch: z.boolean(),
  defaultGeo: iso3,
  fetch: configObject({
    timeoutMs: positiveInt,
    maxBytes: positiveInt,
    maxRedirects: z.number().int().min(0),
    userAgent: z.string().min(1),
    allowedPorts: z.array(z.number().int().min(1).max(65535)).min(1),
    minExtractedWords: z.number().int().min(1),
  }),
  llm: configObject({
    timeoutMs: positiveInt,
    maxInputChars: positiveInt,
    maxOutputTokens: positiveInt,
    // null leaves effort out, for models that reject the parameter.
    effort: z.enum(["low", "medium", "high"]).nullable(),
    fixturesPacingMs: z.number().int().min(0),
  }),
  rateLimit: configObject({ windowSeconds: positiveInt, maxLiveAnalyses: positiveInt }),
  cache: configObject({
    maxEntries: positiveInt,
    ttlSecondsBySection: z
      .record(z.string(), positiveInt)
      .refine((r) => "default" in r, "ttlSecondsBySection needs a \"default\" entry"),
    remote: configObject({
      enabled: z.boolean(),
      // Bounds what a slow store can add to an analysis or an auction (D-020).
      timeoutMs: positiveInt,
      keyPrefix: z.string().regex(/^[a-z0-9-]+$/),
    }),
  }),
  lowConfidenceThreshold: unit,
  maxTextChars: positiveInt,
});
export type AppConfig = z.infer<typeof AppConfigSchema>;

const CategorySchema = configObject({
  id: z.string().regex(/^[a-z]+\.[a-z]+$/, "Category ids look like tier1.name"),
  name: z.string().min(1),
  tier1: z.string().min(1),
  tier1Name: z.string().min(1),
  keywords: z.array(z.string().min(1)).min(1),
  iabCode: z.string().nullable(),
});

const cueStages = IntentStageSchema.exclude(["none"]);

export const TaxonomyConfigSchema = configObject({
  categories: z.array(CategorySchema).min(1),
  sensitiveCategories: z.array(z.string()),
  intentCues: z.record(cueStages, z.array(z.string().min(1)).min(1)),
  sentimentLexicon: configObject({
    positive: z.array(z.string().min(1)),
    negative: z.array(z.string().min(1)),
  }),
  riskTerms: z.array(
    configObject({
      term: z.string().min(1),
      tier: SuitabilityTierSchema,
      exemptWhenTier1: z.array(z.string()),
    }),
  ),
  qualityRules: configObject({
    baseScore: z.number().min(0).max(100),
    lengthPoints: z.number().min(0).max(100),
    minWordsForFull: positiveInt,
    headingBonus: z.number().min(0),
    listBonus: z.number().min(0),
    shortBelowWords: z.number().int().min(0),
    shortPenalty: z.number().min(0),
  }),
  heuristic: configObject({
    titleWeight: z.number().min(1),
    maxCategories: z.number().int().min(1).max(3),
    minCategoryShare: unit,
    shareWeight: unit,
    categorySaturationHits: z.number().positive(),
    fallbackCategoryId: z.string().min(1),
    fallbackConfidence: unit,
    minIntentHits: z.number().int().min(1),
    intentSaturationHits: z.number().positive(),
    noIntentConfidenceAtZero: unit,
    noIntentConfidenceDrop: unit,
    intentStageWeights: z.record(cueStages, z.number().positive()),
    sentimentSmoothing: z.number().min(0),
    sentimentCutoffs: configObject({ positive: z.number().min(0).max(1), negative: z.number().min(-1).max(0) }),
    maxKeywords: z.number().int().min(1).max(12),
    maxEntities: z.number().int().min(0),
    summaryMaxChars: z.number().int().min(40),
    placePrepositions: z.array(z.string().min(1)),
    stopwords: z.array(z.string().min(1)),
  }),
});
export type TaxonomyConfig = z.infer<typeof TaxonomyConfigSchema>;

export const CampaignSchema = configObject({
  id: z.string().regex(/^[a-z0-9-]+$/, "Campaign ids are kebab-case"),
  advertiser: z.string().min(1),
  name: z.string().min(1),
  vertical: z.string().min(1),
  creative: configObject({ headline: z.string(), body: z.string(), cta: z.string() }),
  baseBidCpm: z.number().positive(),
  dailyBudget: z.number().positive(),
  dealIds: z.array(z.string()).optional(),
  targeting: configObject({
    categoriesInclude: z.array(z.string()),
    categoriesExclude: z.array(z.string()),
    intentStages: z.array(IntentStageSchema),
    maxSuitability: SuitabilityTierSchema,
    keywordsInclude: z.array(z.string()),
    geo: z.array(iso3),
    avoidSensitive: z.boolean(),
    domainsInclude: z.array(z.string()).optional(),
  }),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const CampaignsConfigSchema = configObject({ campaigns: z.array(CampaignSchema).min(1) });
export type CampaignsConfig = z.infer<typeof CampaignsConfigSchema>;

const byIntent = z.record(IntentStageSchema, z.number().positive());

export const AuctionConfigSchema = configObject({
  currency: z.literal("USD"),
  floors: configObject({
    default: z.number().positive(),
    byTier1: z.record(z.string(), z.number().positive()),
    intentMultiplier: byIntent,
  }),
  relevanceWeights: configObject({
    category: unit,
    intent: unit,
    keywords: unit,
    sentiment: unit,
  }).refine(
    (w) => Math.abs(w.category + w.intent + w.keywords + w.sentiment - 1) < 1e-6,
    "relevanceWeights must sum to 1",
  ),
  relevance: configObject({
    categoryWhenAny: unit,
    intentWhenAny: unit,
    keywordsWhenNone: unit,
    sentimentScore: z.record(SentimentSchema, unit),
  }),
  bidFormula: configObject({ minMultiplier: z.number().positive(), maxMultiplier: z.number().positive() })
    .refine((b) => b.minMultiplier <= b.maxMultiplier, "minMultiplier must not exceed maxMultiplier"),
  intentModifiers: byIntent,
  negativeSentimentModifier: z.number().positive(),
  control: configObject({ bidMultiplier: z.number().positive(), floor: z.number().positive() }),
  dealPriority: z.boolean(),
  tmaxMs: positiveInt,
  simulatedTimingsMs: configObject({ cacheLookup: z.number().min(0), auction: z.number().min(0) }),
  domainFallback: configObject({
    categoryId: z.string().min(1),
    confidence: unit,
    intentStage: IntentStageSchema,
    suitability: SuitabilityTierSchema,
    sentiment: SentimentSchema,
    qualityScore: z.number().min(0).max(100),
    ttlSeconds: positiveInt,
  }),
  bidRequest: configObject({
    banner: configObject({ w: positiveInt, h: positiveInt }),
    devicetype: z.number().int().min(1),
    gdpr: z.union([z.literal(0), z.literal(1)]),
    qualityBuckets: configObject({ high: z.number().min(0).max(100), medium: z.number().min(0).max(100) })
      .refine((q) => q.medium <= q.high, "qualityBuckets.medium must not exceed high"),
  }),
});
export type AuctionConfig = z.infer<typeof AuctionConfigSchema>;

export const ExperimentConfigSchema = configObject({
  defaultImpressions: positiveInt,
  defaultSeed: z.number().int().min(0),
  minImpressions: positiveInt,
  maxImpressions: positiveInt,
  treatmentShare: z.number().gt(0).lt(1),
  baseCtr: unit,
  ctrLiftPerRelevance: z.number().min(0),
  baseCvrPerClick: unit,
  cvrLiftPerIntent: byIntent,
  controlAssumedRelevance: unit,
  noise: unit,
  controlCvrMultiplier: z.number().positive(),
});
export type ExperimentConfig = z.infer<typeof ExperimentConfigSchema>;

export const DealsConfigSchema = configObject({
  geoShare: z
    .record(iso3, unit)
    .refine((g) => Object.values(g).reduce((a, b) => a + b, 0) <= 1 + 1e-9, "geoShare values must sum to at most 1"),
  seedDeals: z.array(configObject({ name: z.string().min(1), rules: DealRulesSchema })),
  similarity: configObject({
    textWeight: z.number().min(0),
    categoryWeight: z.number().min(0),
    maxResults: positiveInt,
    minScore: unit,
    minTermLength: positiveInt,
    sharedTermsShown: z.number().int().min(0),
    // Filler words a page can share with any other; IDF handles words on every page.
    stopwords: z.array(z.string().min(1)),
  }).refine((s) => s.textWeight + s.categoryWeight > 0, "similarity: textWeight + categoryWeight must be above 0"),
  // Plain-language brief -> deal rules (D-021). Phrases are matched as whole words.
  brief: configObject({
    maxChars: positiveInt,
    maxCategories: positiveInt,
    defaultMaxSuitability: BriefSuitabilitySchema,
    negationCues: z.array(z.string().min(1)).min(1),
    ignoreKeywords: z.array(z.string().min(1)),
    tier1Aliases: z.record(z.string(), z.array(z.string().min(1))),
    intentPhrases: z.array(
      configObject({ stages: z.array(IntentStageSchema).min(1), phrases: z.array(z.string().min(1)).min(1) }),
    ),
    suitabilityPhrases: z.array(
      configObject({ tier: BriefSuitabilitySchema, phrases: z.array(z.string().min(1)).min(1) }),
    ),
    geoNames: z.record(iso3, z.array(z.string().min(1)).min(1)),
  }),
});
export type DealsConfig = z.infer<typeof DealsConfigSchema>;
