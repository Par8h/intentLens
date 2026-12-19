import { z } from "zod";
import { BriefSuitabilitySchema, type DealsConfig, type TaxonomyConfig } from "@/core/configSchemas";
import { IntentStageSchema } from "@/core/contracts";

/**
 * What the model may answer: only ids the deal builder accepts. An id outside
 * the taxonomy or geo list fails parsing, which falls back to the built-in
 * parser rather than building a deal that silently matches nothing.
 */
export function briefOutputSchema(taxonomy: TaxonomyConfig, deals: DealsConfig) {
  const refs = [...new Set([...taxonomy.categories.map((c) => c.tier1), ...taxonomy.categories.map((c) => c.id)])];
  const geos = Object.keys(deals.geoShare);
  return z.object({
    categories: z.array(z.enum(refs as [string, ...string[]])),
    intentStages: z.array(IntentStageSchema),
    maxSuitability: BriefSuitabilitySchema,
    geo: z.array(z.enum(geos as [string, ...string[]])),
    notes: z.array(z.string()),
  });
}
export type BriefOutput = z.infer<ReturnType<typeof briefOutputSchema>>;

export function buildBriefPrompt(brief: string, taxonomy: TaxonomyConfig, deals: DealsConfig): string {
  const tier1s = [...new Map(taxonomy.categories.map((c) => [c.tier1, c.tier1Name])).entries()];
  const lines = tier1s.flatMap(([tier1, name]) => [
    `- ${tier1}: all of ${name}`,
    ...taxonomy.categories.filter((c) => c.tier1 === tier1).map((c) => `  - ${c.id}: ${c.name}`),
  ]);
  const geos = Object.entries(deals.brief.geoNames).map(([code, names]) => `${code} (${names[0]})`);
  return [
    "An advertiser describes the readers they want. Turn the description into private-marketplace deal rules and return JSON.",
    "",
    "categories: ids from this list only. Prefer the narrowest ids that fit; use a whole tier1 only when the advertiser means all of it. Never list a tier1 together with its own sub-categories. Empty means any category.",
    ...lines,
    "",
    "intentStages: the reader stages the advertiser wants (empty means any):",
    "- inspiration: browsing ideas, no product chosen",
    "- research: learning how something works or what to look for",
    "- comparison: weighing named options against each other",
    "- purchase_ready: deals, prices, booking or buying now",
    "Do not include 'none' unless the advertiser asks for non-commercial pages.",
    "",
    `maxSuitability, the highest brand risk allowed: low_risk (everyday content only), medium_risk (factual news about incidents is fine) or high_risk. Use ${deals.brief.defaultMaxSuitability} when the advertiser says nothing about risk.`,
    "",
    `geo: reader countries as codes from ${geos.join(", ")}. Empty means all countries.`,
    "",
    "Things the advertiser wants to avoid are never targeted; they only make maxSuitability stricter.",
    "notes: one short line per choice, quoting the words that led to it.",
    "Return the JSON object only.",
    "",
    "Description:",
    brief,
  ].join("\n");
}
