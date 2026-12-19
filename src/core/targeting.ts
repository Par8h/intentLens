import type { AuctionConfig, Campaign } from "./configSchemas";
import type { ContextSignal } from "./contracts";
import { categoryMatches, suitabilityWithin } from "./taxonomy";
import { containsPhrase, normalizeText, round } from "./text";

export type RelevanceComponents = { category: number; intent: number; keywords: number; sentiment: number };

export type TargetingResult = {
  eligible: boolean;
  /** Exclusion reasons when ineligible, match explanations when eligible. */
  reasons: string[];
  relevance: number;
  components: RelevanceComponents;
};

const list = (items: string[]) => items.join(", ");

/** Geo is the one filter that still works without page context (control mode uses it too). */
export function geoExclusion(campaign: Campaign, geo: string): string | null {
  const g = campaign.targeting.geo;
  return g.length > 0 && !g.includes(geo) ? `Excluded: geo ${geo} not in targeting (${list(g)})` : null;
}

/**
 * Brand rules that must all pass before a campaign may bid. Each failure is a
 * sentence a trader can read, because "why didn't my ad serve?" is the first
 * question they ask.
 */
export function hardFilterReasons(campaign: Campaign, signal: ContextSignal, geo: string): string[] {
  const t = campaign.targeting;
  const reasons: string[] = [];

  const geoReason = geoExclusion(campaign, geo);
  if (geoReason) reasons.push(geoReason);
  const excluded = signal.categories.filter((c) => t.categoriesExclude.some((ref) => categoryMatches(ref, c)));
  if (excluded.length > 0) {
    reasons.push(`Excluded: page category ${list(excluded.map((c) => c.id))} is on the brand's exclude list`);
  }
  if (t.categoriesInclude.length > 0) {
    const included = signal.categories.some((c) => t.categoriesInclude.some((ref) => categoryMatches(ref, c)));
    if (!included) reasons.push(`Excluded: no page category matches ${list(t.categoriesInclude)}`);
  }
  if (t.intentStages.length > 0 && !t.intentStages.includes(signal.intent.stage)) {
    reasons.push(`Excluded: intent ${signal.intent.stage} not in targeted stages (${list(t.intentStages)})`);
  }
  if (signal.suitability.tier === "blocked") {
    reasons.push("Excluded: page suitability is blocked for every advertiser");
  } else if (!suitabilityWithin(signal.suitability.tier, t.maxSuitability)) {
    reasons.push(`Excluded: suitability ${signal.suitability.tier} above brand limit ${t.maxSuitability}`);
  }
  if (t.avoidSensitive && signal.sensitive.isSensitive) {
    const cats = signal.sensitive.categories.length > 0 ? ` (${list(signal.sensitive.categories)})` : "";
    reasons.push(`Excluded: sensitive page${cats} and the brand avoids sensitive content`);
  }
  return reasons;
}

function keywordHaystack(signal: ContextSignal): string {
  return normalizeText([signal.title, ...signal.keywords, ...signal.entities.map((e) => e.name)].join(" | "));
}

/** Weighted match of category, intent, keywords and sentiment, each in 0..1. */
export function scoreRelevance(
  campaign: Campaign,
  signal: ContextSignal,
  auction: AuctionConfig,
): { relevance: number; components: RelevanceComponents; reasons: string[] } {
  const t = campaign.targeting;
  const r = auction.relevance;
  const reasons: string[] = [];

  let category = r.categoryWhenAny;
  if (t.categoriesInclude.length > 0) {
    const matches = signal.categories.filter((c) => t.categoriesInclude.some((ref) => categoryMatches(ref, c)));
    const best = matches.sort((a, b) => b.confidence - a.confidence)[0];
    category = best?.confidence ?? 0;
    if (best) reasons.push(`Category ${best.id} matches (confidence ${best.confidence.toFixed(2)})`);
  } else {
    reasons.push("Run of network: any category");
  }

  let intent = r.intentWhenAny;
  if (t.intentStages.length > 0) {
    intent = t.intentStages.includes(signal.intent.stage) ? 1 : 0;
    if (intent === 1) reasons.push(`Intent ${signal.intent.stage} is targeted`);
  }

  let keywords = r.keywordsWhenNone;
  if (t.keywordsInclude.length > 0) {
    const haystack = keywordHaystack(signal);
    const hits = t.keywordsInclude.filter((k) => containsPhrase(haystack, k));
    keywords = hits.length / t.keywordsInclude.length;
    reasons.push(
      hits.length > 0
        ? `Keywords matched: ${list(hits)} (${hits.length}/${t.keywordsInclude.length})`
        : "No targeted keywords on the page",
    );
  }

  const sentiment = r.sentimentScore[signal.sentiment];
  reasons.push(`Sentiment ${signal.sentiment}`);

  const w = auction.relevanceWeights;
  const relevance = round(
    w.category * category + w.intent * intent + w.keywords * keywords + w.sentiment * sentiment,
    4,
  );
  return { relevance, components: { category, intent, keywords, sentiment }, reasons };
}

export function evaluateCampaign(
  campaign: Campaign,
  signal: ContextSignal,
  geo: string,
  auction: AuctionConfig,
): TargetingResult {
  const exclusions = hardFilterReasons(campaign, signal, geo);
  if (exclusions.length > 0) {
    return {
      eligible: false,
      reasons: exclusions,
      relevance: 0,
      components: { category: 0, intent: 0, keywords: 0, sentiment: 0 },
    };
  }
  const { relevance, components, reasons } = scoreRelevance(campaign, signal, auction);
  return { eligible: true, reasons, relevance, components };
}
