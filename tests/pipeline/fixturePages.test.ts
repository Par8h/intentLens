import { describe, expect, it } from "vitest";
import { buildDealFromRules } from "@/pipeline/dealBuilder";
import { fixturePages, samplePages } from "@/pipeline/samples";
import { config } from "@/lib/config";

describe("fixturePages", () => {
  it("brings every sample page through with its fixture", () => {
    const pages = fixturePages();
    expect(pages).toHaveLength(samplePages.length);
    expect(pages.every((p) => p.signal.source === "fixture")).toBe(true);
  });

  it("skips a sample whose fixture is missing", () => {
    const pages = fixturePages({ fixtureFor: (id) => (id === "goa-beach-stays" ? null : fixturePages()[0].signal) });
    expect(pages.map((p) => p.sampleId)).not.toContain("goa-beach-stays");
    expect(pages).toHaveLength(samplePages.length - 1);
  });
});

describe("buildDealFromRules", () => {
  it("open rules (any category, intent and geo) match every low-risk page and use all traffic", () => {
    const pages = fixturePages();
    const { deal, excludedPages } = buildDealFromRules(
      { rules: { categories: [], intentStages: [], maxSuitability: "high_risk", geo: [] } },
      { config, pages },
    );
    const notBlocked = pages.filter((p) => p.signal.suitability.tier !== "blocked");
    expect(deal.matchingPages).toHaveLength(notBlocked.length);
    expect(excludedPages).toHaveLength(pages.length - notBlocked.length);
    expect(deal.estimatedDailyImpressions).toBe(notBlocked.reduce((s, p) => s + p.simulatedDailyImpressions, 0));
  });
});
