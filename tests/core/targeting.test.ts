import { describe, expect, it } from "vitest";
import { evaluateCampaign, geoExclusion, hardFilterReasons, scoreRelevance } from "@/core/targeting";
import { airlineSignal, campaign, config, goaSignal, makeSignal } from "./helpers";

const auction = config.auction;
const coastline = campaign("coastline-stays");

describe("hard filters: one exclusion case per filter", () => {
  it("passes a page that meets every rule", () => {
    expect(hardFilterReasons(coastline, goaSignal, "IND")).toEqual([]);
  });

  it("geo", () => {
    expect(hardFilterReasons(coastline, goaSignal, "USA")).toEqual(["Excluded: geo USA not in targeting (IND)"]);
    expect(geoExclusion(campaign("wanderly-luggage"), "USA")).toBeNull();
  });

  it("category exclude list", () => {
    const reasons = hardFilterReasons(campaign("skyhop-air"), airlineSignal, "IND");
    expect(reasons).toContain("Excluded: page category news.incidents is on the brand's exclude list");
  });

  it("category include list", () => {
    const reasons = hardFilterReasons(campaign("northstar-invest"), goaSignal, "IND");
    expect(reasons).toContain("Excluded: no page category matches finance.investing");
  });

  it("intent stage", () => {
    const page = makeSignal({ intent: { stage: "inspiration" } });
    expect(hardFilterReasons(coastline, page, "IND")).toEqual([
      "Excluded: intent inspiration not in targeted stages (research, comparison, purchase_ready)",
    ]);
  });

  it("suitability above the brand limit", () => {
    const page = makeSignal({ suitability: { tier: "medium_risk" } });
    expect(hardFilterReasons(coastline, page, "IND")).toEqual([
      "Excluded: suitability medium_risk above brand limit low_risk",
    ]);
  });

  it("blocked pages exclude everyone, whatever the brand limit", () => {
    const tolerant = { ...coastline, targeting: { ...coastline.targeting, maxSuitability: "blocked" as const } };
    const page = makeSignal({ suitability: { tier: "blocked" } });
    expect(hardFilterReasons(tolerant, page, "IND")).toEqual([
      "Excluded: page suitability is blocked for every advertiser",
    ]);
  });

  it("sensitive content", () => {
    const page = makeSignal({
      categories: [{ id: "health.fitness", name: "Fitness", tier1: "health", confidence: 0.6 }],
      sensitive: { isSensitive: true, categories: ["health.conditions"] },
    });
    expect(hardFilterReasons(campaign("pulsefit-watch"), page, "IND")).toEqual([
      "Excluded: sensitive page (health.conditions) and the brand avoids sensitive content",
    ]);
    // A brand that accepts sensitive pages is not filtered.
    const kits = makeSignal({
      categories: [{ id: "food.recipes", name: "Recipes", tier1: "food", confidence: 0.7 }],
      intent: { stage: "inspiration" },
      sensitive: { isSensitive: true, categories: [] },
    });
    expect(hardFilterReasons(campaign("crisp-kitchens"), kits, "IND")).toEqual([]);
  });

  it("reports every failing rule, not just the first", () => {
    expect(hardFilterReasons(campaign("skyhop-air"), airlineSignal, "USA")).toHaveLength(4);
  });
});

describe("relevance", () => {
  it("weights category, intent, keywords and sentiment from config", () => {
    const { relevance, components, reasons } = scoreRelevance(coastline, goaSignal, auction);
    expect(components).toEqual({ category: 0.82, intent: 1, keywords: 1, sentiment: 1 });
    // 0.4*0.82 + 0.3*1 + 0.2*1 + 0.1*1
    expect(relevance).toBe(0.928);
    expect(reasons).toContain("Keywords matched: goa, beach, stay (3/3)");
    expect(reasons).toContain("Category travel.hotels matches (confidence 0.82)");
  });

  it("scores open targeting with the configured *WhenAny values", () => {
    const { components } = scoreRelevance(campaign("fizzup-soda"), goaSignal, auction);
    expect(components).toEqual({ category: 0.5, intent: 0.5, keywords: 0.5, sentiment: 1 });
  });

  it("scores partial keyword matches and negative sentiment lower", () => {
    const page = makeSignal({
      categories: [{ id: "travel.air", name: "Air travel", tier1: "travel", confidence: 0.9 }],
      keywords: ["flight", "delay"],
      sentiment: "negative",
      intent: { stage: "comparison" },
    });
    const { components, reasons } = scoreRelevance(campaign("skyhop-air"), page, auction);
    expect(components.keywords).toBe(0.5);
    expect(components.sentiment).toBe(0.2);
    expect(reasons).toContain("Keywords matched: flight (1/2)");
  });

  it("explains when no targeted keyword is present", () => {
    const page = makeSignal({ keywords: [] , title: "Untitled" });
    const { components, reasons } = scoreRelevance(coastline, page, auction);
    expect(components.keywords).toBe(0);
    expect(reasons).toContain("No targeted keywords on the page");
  });

  it("matches keywords in the title and entity names too", () => {
    const page = makeSignal({ title: "Goa stays", keywords: [], entities: [{ name: "Beach Road", type: "place" }] });
    expect(scoreRelevance(coastline, page, auction).components.keywords).toBe(1);
  });
});

describe("evaluateCampaign", () => {
  it("returns zero relevance with reasons when excluded", () => {
    const r = evaluateCampaign(coastline, airlineSignal, "IND", auction);
    expect(r.eligible).toBe(false);
    expect(r.relevance).toBe(0);
    expect(r.reasons.every((x) => x.startsWith("Excluded:"))).toBe(true);
  });

  it("returns relevance and match reasons when eligible", () => {
    const r = evaluateCampaign(coastline, goaSignal, "IND", auction);
    expect(r.eligible).toBe(true);
    expect(r.relevance).toBe(0.928);
  });
});
