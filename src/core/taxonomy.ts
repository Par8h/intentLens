import type { TaxonomyConfig } from "./configSchemas";
import {
  IntentStageSchema,
  SuitabilityTierSchema,
  type IntentStage,
  type SignalCategory,
  type SuitabilityTier,
} from "./contracts";

export type TaxonomyCategory = TaxonomyConfig["categories"][number];

const INTENT_ORDER = IntentStageSchema.options;
const SUITABILITY_ORDER = SuitabilityTierSchema.options;

export function findCategory(taxonomy: TaxonomyConfig, id: string): TaxonomyCategory | undefined {
  return taxonomy.categories.find((c) => c.id === id);
}

/** Readable name for a tier1 id such as "travel", falling back to the id. */
export function tier1Name(taxonomy: TaxonomyConfig, tier1: string): string {
  return taxonomy.categories.find((c) => c.tier1 === tier1)?.tier1Name ?? tier1;
}

/** A targeting reference is either a category id ("travel.hotels") or a tier1 ("travel"). */
export function categoryMatches(ref: string, category: Pick<SignalCategory, "id" | "tier1">): boolean {
  return ref === category.id || ref === category.tier1;
}

/** True when a targeting reference names a real category id or tier1 in the taxonomy. */
export function isKnownCategoryRef(taxonomy: TaxonomyConfig, ref: string): boolean {
  return taxonomy.categories.some((c) => c.id === ref || c.tier1 === ref);
}

/** Sensitive category ids found among the page's categories. */
export function sensitiveCategoriesOf(taxonomy: TaxonomyConfig, categories: SignalCategory[]): string[] {
  const hits = categories.filter((c) => taxonomy.sensitiveCategories.some((ref) => categoryMatches(ref, c)));
  return [...new Set(hits.map((c) => c.id))];
}

export function compareIntent(a: IntentStage, b: IntentStage): number {
  return INTENT_ORDER.indexOf(a) - INTENT_ORDER.indexOf(b);
}

export function compareSuitability(a: SuitabilityTier, b: SuitabilityTier): number {
  return SUITABILITY_ORDER.indexOf(a) - SUITABILITY_ORDER.indexOf(b);
}

/** True when `tier` carries no more risk than `limit`. */
export function suitabilityWithin(tier: SuitabilityTier, limit: SuitabilityTier): boolean {
  return compareSuitability(tier, limit) <= 0;
}

/**
 * One tier more cautious, used when classification confidence is low. Never
 * reaches "blocked": blocking needs evidence, not doubt (D-010).
 */
export function raiseSuitability(tier: SuitabilityTier): SuitabilityTier {
  if (tier === "blocked" || tier === "high_risk") return tier;
  return SUITABILITY_ORDER[SUITABILITY_ORDER.indexOf(tier) + 1];
}

/** The page's main category: highest confidence, ties broken by id for determinism. */
export function topCategory(categories: SignalCategory[]): SignalCategory {
  if (categories.length === 0) throw new Error("A signal needs at least one category");
  return [...categories].sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id))[0];
}
