import type { AuctionConfig, TaxonomyConfig } from "./configSchemas";
import { SCHEMA_VERSION, type ContextSignal } from "./contracts";
import { findCategory } from "./taxonomy";

export type FallbackPage = { url: string; normalizedUrl: string; domain: string };

/**
 * The signal an unseen URL gets at bid time (D-004): the auction never waits for
 * classification, so it bids on a vague, cautious domain-level guess instead.
 * Every value comes from `auction.domainFallback`.
 */
export function domainFallbackSignal(
  page: FallbackPage,
  processedAt: string,
  auction: AuctionConfig,
  taxonomy: TaxonomyConfig,
): ContextSignal {
  const fb = auction.domainFallback;
  const cat = findCategory(taxonomy, fb.categoryId);
  if (!cat) throw new Error(`domainFallback.categoryId "${fb.categoryId}" is not a category`);
  const reason = `No page-level signal for ${page.domain} yet; using the domain fallback until the page is analyzed`;
  return {
    schemaVersion: SCHEMA_VERSION,
    url: page.url,
    normalizedUrl: page.normalizedUrl,
    domain: page.domain,
    title: "",
    language: "en",
    summary: reason,
    categories: [{ id: cat.id, name: cat.name, tier1: cat.tier1, confidence: fb.confidence }],
    keywords: [],
    entities: [],
    sentiment: fb.sentiment,
    sentimentScore: 0,
    intent: { stage: fb.intentStage, confidence: fb.confidence, rationale: reason },
    suitability: { tier: fb.suitability, flags: ["unclassified page"], rationale: reason },
    sensitive: { isSensitive: false, categories: [] },
    quality: { score: fb.qualityScore, signals: ["not analyzed"] },
    source: "domain_fallback",
    fallbackReason: reason,
    processedAt,
    latencyMs: 0,
    ttlSeconds: fb.ttlSeconds,
  };
}
