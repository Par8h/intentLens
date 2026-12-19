import type { DealOffer } from "./bidRequest";
import type { AuctionConfig, DealsConfig } from "./configSchemas";
import { IntentStageSchema, type ContextSignal, type Deal, type DealRules } from "./contracts";
import { categoryMatches, suitabilityWithin, topCategory } from "./taxonomy";
import { fnv1a, round } from "./text";

export type DealPage = {
  sampleId: string;
  title: string;
  signal: ContextSignal;
  simulatedDailyImpressions: number;
};

const INTENT_ORDER = IntentStageSchema.options;

/** Sorted and de-duplicated, so the same rules in any order give the same deal id. */
export function canonicalRules(rules: DealRules): DealRules {
  const uniqSorted = <T extends string>(xs: T[]) => [...new Set(xs)].sort();
  return {
    categories: uniqSorted(rules.categories),
    intentStages: [...new Set(rules.intentStages)].sort((a, b) => INTENT_ORDER.indexOf(a) - INTENT_ORDER.indexOf(b)),
    maxSuitability: rules.maxSuitability,
    geo: uniqSorted(rules.geo),
  };
}

export function dealId(rules: DealRules): string {
  return `IL-${fnv1a(JSON.stringify(canonicalRules(rules)))}`;
}

/** Deal floor = priciest included tier1 floor x the strongest included intent multiplier. */
export function dealFloor(rules: DealRules, auction: AuctionConfig): number {
  const { byTier1, intentMultiplier } = auction.floors;
  const tier1Floors = rules.categories.map((ref) => byTier1[ref.split(".")[0]] ?? auction.floors.default);
  const base = tier1Floors.length > 0 ? Math.max(...tier1Floors) : auction.floors.default;
  const mult = rules.intentStages.length > 0 ? Math.max(...rules.intentStages.map((s) => intentMultiplier[s])) : 1;
  return round(base * mult);
}

export function matchDeal(rules: DealRules, signal: ContextSignal): { match: boolean; reason: string } {
  const cat =
    rules.categories.length === 0
      ? topCategory(signal.categories)
      : signal.categories.find((c) => rules.categories.some((ref) => categoryMatches(ref, c)));
  if (!cat) return { match: false, reason: `No category matches ${rules.categories.join(", ")}` };
  if (rules.intentStages.length > 0 && !rules.intentStages.includes(signal.intent.stage)) {
    return { match: false, reason: `Intent ${signal.intent.stage} is not in the deal` };
  }
  if (!suitabilityWithin(signal.suitability.tier, rules.maxSuitability) || signal.suitability.tier === "blocked") {
    return { match: false, reason: `Suitability ${signal.suitability.tier} is above ${rules.maxSuitability}` };
  }
  return {
    match: true,
    reason: `${cat.id} (${cat.confidence.toFixed(2)}), ${signal.intent.stage} intent, ${signal.suitability.tier}`,
  };
}

/** Share of a page's traffic that comes from the deal's countries (all traffic when geo is open). */
export function geoShareFor(rules: DealRules, deals: DealsConfig): number {
  if (rules.geo.length === 0) return 1;
  return rules.geo.reduce((sum, g) => sum + (deals.geoShare[g] ?? 0), 0);
}

export function defaultDealName(rules: DealRules): string {
  const cats = rules.categories.length > 0 ? rules.categories.join(" + ") : "Any category";
  const intents = rules.intentStages.length > 0 ? rules.intentStages.join("/") : "any intent";
  const geo = rules.geo.length > 0 ? ` (${rules.geo.join(", ")})` : "";
  return `${cats}, ${intents}, up to ${rules.maxSuitability}${geo}`;
}

export type BuildDealInput = {
  rules: DealRules;
  name?: string;
  pages: DealPage[];
  auction: AuctionConfig;
  deals: DealsConfig;
};

export function buildDeal(input: BuildDealInput): Deal {
  const rules = canonicalRules(input.rules);
  const id = dealId(rules);
  const floorCpm = dealFloor(rules, input.auction);
  const matching = input.pages
    .map((p) => ({ page: p, result: matchDeal(rules, p.signal) }))
    .filter((m) => m.result.match);
  const impressions = matching.reduce((sum, m) => sum + m.page.simulatedDailyImpressions, 0);
  return {
    id,
    name: input.name?.trim() || defaultDealName(rules),
    rules,
    floorCpm,
    matchingPages: matching.map((m) => ({ sampleId: m.page.sampleId, title: m.page.title, reason: m.result.reason })),
    estimatedDailyImpressions: Math.round(impressions * geoShareFor(rules, input.deals)),
    pmpSnippet: { private_auction: 0, deals: [{ id, bidfloor: floorCpm, at: 1 }] },
  };
}

/** Seed deals a page qualifies for in this geo, ready to place in imp.pmp. */
export function dealOffersFor(
  signal: ContextSignal,
  geo: string,
  deals: DealsConfig,
  auction: AuctionConfig,
): DealOffer[] {
  return deals.seedDeals
    .filter((d) => (d.rules.geo.length === 0 || d.rules.geo.includes(geo)) && matchDeal(d.rules, signal).match)
    .map((d) => ({ id: dealId(d.rules), floorCpm: dealFloor(d.rules, auction) }));
}
