import type { TaxonomyConfig } from "@/core/configSchemas";
import type { ClassifyInput } from "./types";

/** Cut at a word boundary so the model never sees half a word at the end. */
export function truncateForLlm(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > maxChars * 0.8 ? cut.slice(0, lastSpace) : cut} [truncated]`;
}

export function buildPrompt(input: ClassifyInput, taxonomy: TaxonomyConfig, maxChars: number): string {
  const categories = taxonomy.categories.map((c) => `- ${c.id}: ${c.name} (${c.tier1Name})`).join("\n");
  return [
    "You label web pages for contextual advertising. Read the page and return JSON with these fields.",
    "",
    "categories: 1 to 3 entries, best first, each with an id from this list only and a confidence from 0 to 1:",
    categories,
    "",
    "intent.stage, the reader's commercial stage:",
    "- none: no buying interest (news, recaps, opinion)",
    "- inspiration: browsing ideas, no product chosen",
    "- research: learning how something works or what to look for",
    "- comparison: weighing named options against each other",
    "- purchase_ready: deals, prices, booking or buying now",
    "intent.confidence 0 to 1; intent.rationale one short sentence citing the page.",
    "",
    "suitability.tier, brand risk of placing ads next to this page:",
    "- low_risk: everyday content",
    "- medium_risk: incidents, accidents or strong negative news handled factually",
    "- high_risk: graphic violence, disasters with casualties, extremism, adult themes",
    "- blocked: content no brand should appear next to",
    "Judge the context: a 'crash' in a market or a match report is not a safety risk.",
    "suitability.flags: short risk labels (empty if none); suitability.rationale one short sentence.",
    "",
    "sentiment: positive, neutral or negative; sentimentScore from -1 to 1.",
    "summary: one neutral sentence. keywords: up to 12 lowercase terms an advertiser would target.",
    "entities: named places, brands, products, people, orgs and events on the page (type 'other' if unsure).",
    "Use only what the page says. Return the JSON object only.",
    "",
    `Title: ${input.title}`,
    `Domain: ${input.domain}`,
    "Text:",
    truncateForLlm(input.text, maxChars),
  ].join("\n");
}
