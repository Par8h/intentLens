import { describe, expect, it } from "vitest";
import {
  categoryMatches,
  compareIntent,
  compareSuitability,
  findCategory,
  isKnownCategoryRef,
  raiseSuitability,
  sensitiveCategoriesOf,
  suitabilityWithin,
  tier1Name,
  topCategory,
} from "@/core/taxonomy";
import { config } from "./helpers";

const tax = config.taxonomy;
const cat = (id: string, tier1: string, confidence = 0.5) => ({ id, name: id, tier1, confidence });

describe("lookups", () => {
  it("finds categories and tier1 names", () => {
    expect(findCategory(tax, "travel.hotels")?.tier1).toBe("travel");
    expect(findCategory(tax, "travel.cruises")).toBeUndefined();
    expect(tier1Name(tax, "finance")).toBe("Personal finance");
    expect(tier1Name(tax, "unknown")).toBe("unknown");
  });

  it("matches a reference by category id or by tier1", () => {
    const c = cat("travel.hotels", "travel");
    expect(categoryMatches("travel.hotels", c)).toBe(true);
    expect(categoryMatches("travel", c)).toBe(true);
    expect(categoryMatches("travel.air", c)).toBe(false);
    expect(categoryMatches("trav", c)).toBe(false);
  });

  it("lists sensitive categories on the page", () => {
    const cats = [cat("health.conditions", "health"), cat("health.fitness", "health"), cat("news.politics", "news")];
    expect(sensitiveCategoriesOf(tax, cats)).toEqual(["health.conditions", "news.politics"]);
    expect(sensitiveCategoriesOf(tax, [cat("travel.hotels", "travel")])).toEqual([]);
  });
});

describe("isKnownCategoryRef", () => {
  it("accepts category ids and tier1s, rejects anything else", () => {
    expect(isKnownCategoryRef(config.taxonomy, "travel")).toBe(true);
    expect(isKnownCategoryRef(config.taxonomy, "travel.hotels")).toBe(true);
    expect(isKnownCategoryRef(config.taxonomy, "travel.space")).toBe(false);
    expect(isKnownCategoryRef(config.taxonomy, "")).toBe(false);
  });
});

describe("ordering", () => {
  it("orders intent stages from none to purchase_ready", () => {
    expect(compareIntent("none", "purchase_ready")).toBeLessThan(0);
    expect(compareIntent("comparison", "research")).toBeGreaterThan(0);
    expect(compareIntent("research", "research")).toBe(0);
  });

  it("orders suitability from low_risk to blocked", () => {
    expect(compareSuitability("low_risk", "blocked")).toBeLessThan(0);
    expect(suitabilityWithin("low_risk", "medium_risk")).toBe(true);
    expect(suitabilityWithin("medium_risk", "medium_risk")).toBe(true);
    expect(suitabilityWithin("high_risk", "medium_risk")).toBe(false);
  });

  it("raises suitability one tier but never to blocked", () => {
    expect(raiseSuitability("low_risk")).toBe("medium_risk");
    expect(raiseSuitability("medium_risk")).toBe("high_risk");
    expect(raiseSuitability("high_risk")).toBe("high_risk");
    expect(raiseSuitability("blocked")).toBe("blocked");
  });
});

describe("topCategory", () => {
  it("picks the highest confidence, breaking ties by id", () => {
    expect(topCategory([cat("b.x", "b", 0.4), cat("a.x", "a", 0.9)]).id).toBe("a.x");
    expect(topCategory([cat("b.x", "b", 0.5), cat("a.x", "a", 0.5)]).id).toBe("a.x");
  });

  it("refuses an empty list", () => {
    expect(() => topCategory([])).toThrow();
  });
});
