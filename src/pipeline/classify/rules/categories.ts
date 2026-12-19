import type { TaxonomyConfig } from "@/core/configSchemas";
import type { SignalCategory } from "@/core/contracts";
import { findCategory, type TaxonomyCategory } from "@/core/taxonomy";
import { clamp, countPhrase, round } from "@/core/text";

export type KeywordHit = { keyword: string; count: number };
export type CategoryScore = { category: TaxonomyCategory; score: number; hits: KeywordHit[] };

/** Weighted keyword hits per category; title hits count `titleWeight` times. Inputs are normalised text. */
export function scoreCategories(title: string, body: string, taxonomy: TaxonomyConfig): CategoryScore[] {
  const { titleWeight } = taxonomy.heuristic;
  return taxonomy.categories.map((category) => {
    const hits = category.keywords
      .map((keyword) => ({
        keyword,
        count: countPhrase(body, keyword) + titleWeight * countPhrase(title, keyword),
      }))
      .filter((h) => h.count > 0);
    return { category, score: hits.reduce((sum, h) => sum + h.count, 0), hits };
  });
}

function toSignalCategory(category: TaxonomyCategory, confidence: number): SignalCategory {
  return { id: category.id, name: category.name, tier1: category.tier1, confidence };
}

/**
 * Keeps categories holding at least `minCategoryShare` of all hits (the top one
 * always), up to `maxCategories`. Confidence blends share (how dominant) with
 * strength (how much evidence), so one stray hit never looks certain.
 */
export function pickCategories(scores: CategoryScore[], taxonomy: TaxonomyConfig): SignalCategory[] {
  const h = taxonomy.heuristic;
  const ranked = scores
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.category.id.localeCompare(b.category.id));
  const total = ranked.reduce((sum, s) => sum + s.score, 0);
  if (total === 0) {
    const fallback = findCategory(taxonomy, h.fallbackCategoryId);
    // Config cross-check guarantees the id exists; this guards direct callers in tests.
    if (!fallback) throw new Error(`Unknown fallback category "${h.fallbackCategoryId}"`);
    return [toSignalCategory(fallback, h.fallbackConfidence)];
  }
  return ranked
    .filter((s, i) => i === 0 || s.score / total >= h.minCategoryShare)
    .slice(0, h.maxCategories)
    .map((s) => {
      const share = s.score / total;
      const strength = Math.min(1, s.score / h.categorySaturationHits);
      return toSignalCategory(s.category, round(clamp(h.shareWeight * share + (1 - h.shareWeight) * strength, 0, 1)));
    });
}
