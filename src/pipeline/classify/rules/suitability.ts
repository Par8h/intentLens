import type { TaxonomyConfig } from "@/core/configSchemas";
import type { ContextSignal, SuitabilityTier } from "@/core/contracts";
import { compareSuitability, raiseSuitability } from "@/core/taxonomy";
import { containsPhrase } from "@/core/text";

export type SuitabilityInput = {
  text: string; // normalised title + body
  topTier1: string;
  topConfidence: number;
  lowConfidenceThreshold: number;
};

/**
 * Risk terms set the tier, unless the page's main topic makes the word harmless
 * ("crash" on a finance page is a market fall). Sensitivity is reported
 * separately and does not raise risk: a diabetes recipe page is safe for brands.
 * Low confidence raises one tier, never to blocked (D-010).
 */
export function assessSuitability(input: SuitabilityInput, taxonomy: TaxonomyConfig): ContextSignal["suitability"] {
  let tier: SuitabilityTier = "low_risk";
  const flags: string[] = [];
  const exempted: string[] = [];
  for (const risk of taxonomy.riskTerms) {
    if (!containsPhrase(input.text, risk.term)) continue;
    if (risk.exemptWhenTier1.includes(input.topTier1)) {
      exempted.push(risk.term);
      continue;
    }
    flags.push(risk.term);
    if (compareSuitability(risk.tier, tier) > 0) tier = risk.tier;
  }

  const parts: string[] = [];
  parts.push(flags.length > 0 ? `Risk terms found: ${flags.join(", ")}.` : "No risk terms found.");
  if (exempted.length > 0) {
    parts.push(`Ignored in a ${input.topTier1} context: ${exempted.join(", ")}.`);
  }
  if (input.topConfidence < input.lowConfidenceThreshold) {
    const raised = raiseSuitability(tier);
    if (raised !== tier) {
      parts.push(`Raised from ${tier} because topic confidence ${input.topConfidence} is below ${input.lowConfidenceThreshold}.`);
      tier = raised;
      flags.push("low topic confidence");
    }
  }
  return { tier, flags, rationale: parts.join(" ") };
}
