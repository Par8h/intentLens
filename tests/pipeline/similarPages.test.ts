import { describe, expect, it } from "vitest";
import { SimilarPageSchema } from "@/core/featureContracts";
import { similarPagesBySample } from "@/pipeline/similarPages";
import { samplePages } from "@/pipeline/samples";
import { config } from "./helpers";

describe("similarPagesBySample", () => {
  const all = similarPagesBySample();

  it("has an entry for every sample, each a valid SimilarPage list within maxResults", () => {
    expect(Object.keys(all).sort()).toEqual(samplePages.map((s) => s.id).sort());
    for (const list of Object.values(all)) {
      expect(list.length).toBeLessThanOrEqual(config.deals.similarity.maxResults);
      for (const p of list) expect(SimilarPageSchema.parse(p)).toBeTruthy();
    }
  });

  it("pairs the two food-and-health pages, which share ingredients", () => {
    expect(all["monsoon-recipes"][0]?.sampleId).toBe("diabetes-meal-ideas");
  });

  it("shows that the closest page to Goa is not brand-safe: similar is not safe", () => {
    const top = all["goa-beach-stays"][0];
    expect(top?.topCategory.tier1).toBe("travel");
    expect(top?.suitability).not.toBe("low_risk");
  });

  it("flags a sensitive match, since deal rules filter on suitability only", () => {
    const diabetes = all["monsoon-recipes"].find((p) => p.sampleId === "diabetes-meal-ideas");
    expect(diabetes?.sensitive).toBe(true);
  });

  it("is the same on every call", () => {
    expect(similarPagesBySample()).toEqual(all);
  });
});
