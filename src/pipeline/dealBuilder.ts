import type { DealRequest, DealResponse } from "@/core/contracts";
import { buildDeal, canonicalRules, dealId, matchDeal } from "@/core/deals";
import { isKnownCategoryRef } from "@/core/taxonomy";
import { config as appConfig, type Config } from "@/lib/config";
import { PipelineInputError } from "./inputError";
import { fixturePages, type FixturePage } from "./samples";

export type DealDeps = {
  config: Pick<Config, "taxonomy" | "auction" | "deals" | "campaigns">;
  pages: FixturePage[];
};

export function defaultDealDeps(): DealDeps {
  return { config: appConfig, pages: fixturePages() };
}

/** Deal builder: rules -> deal over the sample fixtures, plus why each other page is left out. */
export function buildDealFromRules(input: DealRequest, deps: DealDeps = defaultDealDeps()): DealResponse {
  const { config, pages } = deps;
  // An unknown ref would silently match nothing, which looks like a bug in the deal.
  const unknown = input.rules.categories.filter((ref) => !isKnownCategoryRef(config.taxonomy, ref));
  if (unknown.length > 0) {
    throw new PipelineInputError("BAD_INPUT", `Unknown categories: ${unknown.join(", ")}`);
  }

  const deal = buildDeal({ rules: input.rules, name: input.name, pages, auction: config.auction, deals: config.deals });
  const rules = canonicalRules(input.rules);
  const matched = new Set(deal.matchingPages.map((p) => p.sampleId));
  const excludedPages = pages
    .filter((p) => !matched.has(p.sampleId))
    .map((p) => ({ sampleId: p.sampleId, title: p.title, reason: matchDeal(rules, p.signal).reason }));
  const seed = config.deals.seedDeals.find((d) => dealId(d.rules) === deal.id);
  const seedDeal = seed
    ? { name: seed.name, buyers: config.campaigns.filter((c) => c.dealIds?.includes(deal.id)).map((c) => c.advertiser) }
    : null;

  return { deal, excludedPages, seedDeal };
}
