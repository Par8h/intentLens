import { ContextSignalSchema, SCHEMA_VERSION, type ContextSignal } from "@/core/contracts";
import { sensitiveCategoriesOf, topCategory } from "@/core/taxonomy";
import { normalizeText } from "@/core/text";
import { ttlSecondsFor } from "../ttl";
import { pickCategories, scoreCategories } from "./rules/categories";
import { extractEntities, extractKeywords, summarize } from "./rules/extractors";
import { detectIntent } from "./rules/intent";
import { assessQuality } from "./rules/quality";
import { detectSentiment } from "./rules/sentiment";
import { assessSuitability } from "./rules/suitability";
import type { ClassifyContext, ClassifyInput, Classifier } from "./types";

/**
 * Tier 1: keyword, cue and lexicon scoring from config/taxonomy.json. Free,
 * a few milliseconds, always available, so it is the baseline every other tier
 * falls back to (D-005).
 */
export function classifyHeuristic(input: ClassifyInput, ctx: ClassifyContext): ContextSignal {
  const started = ctx.now();
  const { taxonomy, app } = ctx.config;
  const title = normalizeText(input.title);
  const body = normalizeText(input.text);
  const all = `${title} ${body}`;

  const scores = scoreCategories(title, body, taxonomy);
  const categories = pickCategories(scores, taxonomy);
  const top = topCategory(categories);
  const sensitive = sensitiveCategoriesOf(taxonomy, categories);
  const sentiment = detectSentiment(all, taxonomy);

  const signal = {
    schemaVersion: SCHEMA_VERSION,
    url: input.url,
    normalizedUrl: input.normalizedUrl,
    domain: input.domain,
    title: input.title,
    language: input.language ?? "en",
    summary: summarize(input.text, taxonomy),
    categories,
    keywords: extractKeywords(
      all,
      scores,
      categories.map((c) => c.id),
      taxonomy,
    ),
    entities: extractEntities(input.text, taxonomy),
    sentiment: sentiment.sentiment,
    sentimentScore: sentiment.sentimentScore,
    intent: detectIntent(title, body, taxonomy),
    suitability: assessSuitability(
      {
        text: all,
        topTier1: top.tier1,
        topConfidence: top.confidence,
        lowConfidenceThreshold: app.lowConfidenceThreshold,
      },
      taxonomy,
    ),
    sensitive: { isSensitive: sensitive.length > 0, categories: sensitive },
    quality: assessQuality(input.text, taxonomy),
    source: "heuristic" as const,
    processedAt: new Date(started).toISOString(),
    latencyMs: Math.max(0, ctx.now() - started),
    ttlSeconds: ttlSecondsFor(app, input.section, top.tier1),
  };
  return ContextSignalSchema.parse(signal);
}

export const heuristicClassifier: Classifier = {
  name: "heuristic",
  classify: async (input, ctx) => classifyHeuristic(input, ctx),
};
