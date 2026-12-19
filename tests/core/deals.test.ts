import { describe, expect, it } from "vitest";
import type { DealRules } from "@/core/contracts";
import { DealSchema } from "@/core/contracts";
import {
  buildDeal,
  canonicalRules,
  dealFloor,
  dealId,
  dealOffersFor,
  defaultDealName,
  geoShareFor,
  matchDeal,
  type DealPage,
} from "@/core/deals";
import { airlineSignal, config, goaSignal, makeSignal } from "./helpers";

const travelDeal: DealRules = {
  categories: ["travel"],
  intentStages: ["research", "comparison", "purchase_ready"],
  maxSuitability: "low_risk",
  geo: ["IND"],
};

const phoneSignal = makeSignal({
  categories: [{ id: "technology.phones", name: "Smartphones", tier1: "technology", confidence: 0.9 }],
  intent: { stage: "purchase_ready" },
});

const pages: DealPage[] = [
  { sampleId: "goa-beach-stays", title: "Goa stays", signal: goaSignal, simulatedDailyImpressions: 42000 },
  { sampleId: "airline-emergency-landing", title: "Flight", signal: airlineSignal, simulatedDailyImpressions: 65000 },
  { sampleId: "budget-phone-deals", title: "Phones", signal: phoneSignal, simulatedDailyImpressions: 30000 },
];

describe("deal ids", () => {
  it("are IL- plus 8 hex chars and ignore rule order and duplicates", () => {
    const shuffled: DealRules = {
      categories: ["travel", "travel"],
      intentStages: ["purchase_ready", "research", "comparison"],
      maxSuitability: "low_risk",
      geo: ["IND"],
    };
    expect(dealId(travelDeal)).toMatch(/^IL-[0-9A-F]{8}$/);
    expect(dealId(shuffled)).toBe(dealId(travelDeal));
    expect(canonicalRules(shuffled).intentStages).toEqual(["research", "comparison", "purchase_ready"]);
  });

  it("change when any rule changes", () => {
    expect(dealId({ ...travelDeal, maxSuitability: "medium_risk" })).not.toBe(dealId(travelDeal));
    expect(dealId({ ...travelDeal, geo: [] })).not.toBe(dealId(travelDeal));
  });

  it("match the seed deal referenced in campaigns.json", () => {
    expect(dealId(travelDeal)).toBe("IL-F9EDE820");
  });
});

describe("matchDeal", () => {
  it("explains a match", () => {
    expect(matchDeal(travelDeal, goaSignal)).toEqual({
      match: true,
      reason: "travel.hotels (0.82), comparison intent, low_risk",
    });
  });

  it("explains each kind of miss", () => {
    expect(matchDeal(travelDeal, phoneSignal).reason).toBe("No category matches travel");
    expect(matchDeal(travelDeal, makeSignal({ intent: { stage: "none" } })).reason).toBe(
      "Intent none is not in the deal",
    );
    expect(matchDeal(travelDeal, makeSignal({ suitability: { tier: "medium_risk" } })).reason).toBe(
      "Suitability medium_risk is above low_risk",
    );
    const anyRisk = { ...travelDeal, maxSuitability: "blocked" as const };
    expect(matchDeal(anyRisk, makeSignal({ suitability: { tier: "blocked" } })).match).toBe(false);
  });

  it("treats empty categories and intents as open", () => {
    const open: DealRules = { categories: [], intentStages: [], maxSuitability: "medium_risk", geo: [] };
    expect(matchDeal(open, airlineSignal).match).toBe(true);
  });
});

describe("pricing and reach", () => {
  it("prices the deal from the priciest category and strongest intent", () => {
    expect(dealFloor(travelDeal, config.auction)).toBe(1.56); // 1.2 * 1.3
    expect(dealFloor({ ...travelDeal, categories: ["travel.hotels", "finance"] }, config.auction)).toBe(1.95);
    expect(dealFloor({ ...travelDeal, categories: [], intentStages: [] }, config.auction)).toBe(0.8);
  });

  it("scales reach by the deal's geo share", () => {
    expect(geoShareFor(travelDeal, config.deals)).toBe(0.7);
    expect(geoShareFor({ ...travelDeal, geo: [] }, config.deals)).toBe(1);
    expect(geoShareFor({ ...travelDeal, geo: ["IND", "USA", "FRA"] }, config.deals)).toBeCloseTo(0.8);
  });
});

describe("buildDeal", () => {
  const deal = buildDeal({ rules: travelDeal, pages, auction: config.auction, deals: config.deals });

  it("demo step 4: the travel-intent deal covers the Goa page", () => {
    expect(deal.id).toBe("IL-F9EDE820");
    expect(deal.matchingPages).toEqual([
      { sampleId: "goa-beach-stays", title: "Goa stays", reason: "travel.hotels (0.82), comparison intent, low_risk" },
    ]);
    expect(deal.estimatedDailyImpressions).toBe(29400); // 42000 * 0.7
    expect(deal.pmpSnippet).toEqual({ private_auction: 0, deals: [{ id: "IL-F9EDE820", bidfloor: 1.56, at: 1 }] });
    expect(DealSchema.parse(deal)).toEqual(deal);
  });

  it("names itself from the rules unless given a name", () => {
    expect(deal.name).toBe("travel, research/comparison/purchase_ready, up to low_risk (IND)");
    expect(defaultDealName({ categories: [], intentStages: [], maxSuitability: "low_risk", geo: [] })).toBe(
      "Any category, any intent, up to low_risk",
    );
    const named = buildDeal({ rules: travelDeal, name: "  Goa Q4 ", pages, auction: config.auction, deals: config.deals });
    expect(named.name).toBe("Goa Q4");
  });

  it("returns zero reach when nothing matches", () => {
    const none = buildDeal({
      rules: { ...travelDeal, categories: ["finance"] },
      pages,
      auction: config.auction,
      deals: config.deals,
    });
    expect(none.matchingPages).toEqual([]);
    expect(none.estimatedDailyImpressions).toBe(0);
  });
});

describe("dealOffersFor", () => {
  it("offers the seed deal to a matching page in its geo only", () => {
    expect(dealOffersFor(goaSignal, "IND", config.deals, config.auction)).toEqual([
      { id: "IL-F9EDE820", floorCpm: 1.56 },
    ]);
    expect(dealOffersFor(goaSignal, "USA", config.deals, config.auction)).toEqual([]);
    expect(dealOffersFor(airlineSignal, "IND", config.deals, config.auction)).toEqual([]);
  });
});
