import { describe, expect, it } from "vitest";
import { config, parseConfig, rawConfig, type RawConfig } from "@/lib/config";

// Deep copy so each test can break one file without affecting the others.
function cloneRaw(): RawConfig {
  return structuredClone(rawConfig) as RawConfig;
}

type Json = Record<string, unknown>;

describe("committed config", () => {
  it("loads and validates every config file", () => {
    expect(config.campaigns).toHaveLength(10);
    expect(config.taxonomy.categories.length).toBeGreaterThan(0);
    expect(config.app.defaultGeo).toBe("IND");
    expect(config.experiment.defaultImpressions).toBe(20000);
  });

  it("allows documentation keys starting with an underscore", () => {
    const raw = cloneRaw();
    (raw.app as Json)._anotherNote = "fine";
    expect(() => parseConfig(raw)).not.toThrow();
  });
});

describe("invalid config fails loudly", () => {
  it("rejects an unknown key (likely a typo)", () => {
    const raw = cloneRaw();
    (raw.app as Json).llmEnabeld = true;
    expect(() => parseConfig(raw)).toThrow(/app\.json[\s\S]*llmEnabeld/);
  });

  it("rejects a suitability tier that does not exist", () => {
    const raw = cloneRaw();
    const campaigns = (raw.campaigns as { campaigns: Json[] }).campaigns;
    (campaigns[0].targeting as Json).maxSuitability = "very_safe";
    expect(() => parseConfig(raw)).toThrow(/campaigns\.json/);
  });

  it("rejects relevance weights that do not sum to 1", () => {
    const raw = cloneRaw();
    ((raw.auction as Json).relevanceWeights as Json).category = 0.9;
    expect(() => parseConfig(raw)).toThrow(/sum to 1/);
  });

  it("rejects a campaign that targets a category missing from the taxonomy", () => {
    const raw = cloneRaw();
    const campaigns = (raw.campaigns as { campaigns: Json[] }).campaigns;
    (campaigns[0].targeting as Json).categoriesInclude = ["travel.cruises"];
    expect(() => parseConfig(raw)).toThrow(/unknown category "travel\.cruises"/);
  });

  it("rejects a heuristic fallback category missing from the taxonomy", () => {
    const raw = cloneRaw();
    ((raw.taxonomy as Json).heuristic as Json).fallbackCategoryId = "general.misc";
    expect(() => parseConfig(raw)).toThrow(/fallbackCategoryId "general\.misc"/);
  });

  it("rejects a remote cache timeout that does not fit inside the auction deadline", () => {
    const raw = cloneRaw();
    (((raw.app as Json).cache as Json).remote as Json).timeoutMs = 200;
    expect(() => parseConfig(raw)).toThrow(/cache\.remote\.timeoutMs \(200\) must be below auction tmaxMs \(200\)/);
  });

  it("rejects brief aliases for an unknown tier1 or a country missing from geoShare", () => {
    const raw = cloneRaw();
    const brief = (raw.deals as Json).brief as Json;
    (brief.tier1Aliases as Json).space = ["space"];
    (brief.geoNames as Json).FRA = ["france"];
    expect(() => parseConfig(raw)).toThrow(/brief\.tier1Aliases has unknown tier1 "space"[\s\S]*brief\.geoNames has "FRA"/);
  });

  it("rejects a brief that may ask for blocked pages", () => {
    const raw = cloneRaw();
    ((raw.deals as Json).brief as Json).defaultMaxSuitability = "blocked";
    expect(() => parseConfig(raw)).toThrow(/defaultMaxSuitability/);
  });

  it("rejects similarity weights that are both zero", () => {
    const raw = cloneRaw();
    const sim = (raw.deals as Json).similarity as Json;
    sim.textWeight = 0;
    sim.categoryWeight = 0;
    expect(() => parseConfig(raw)).toThrow(/textWeight \+ categoryWeight/);
  });

  it("rejects a domain fallback category missing from the taxonomy", () => {
    const raw = cloneRaw();
    ((raw.auction as Json).domainFallback as Json).categoryId = "general.misc";
    expect(() => parseConfig(raw)).toThrow(/domainFallback\.categoryId "general\.misc"/);
  });

  it("rejects a positive sentiment cut-off above 1", () => {
    const raw = cloneRaw();
    (((raw.taxonomy as Json).heuristic as Json).sentimentCutoffs as Json).positive = 1.5;
    expect(() => parseConfig(raw)).toThrow(/taxonomy\.json/);
  });

  it("rejects duplicate campaign ids", () => {
    const raw = cloneRaw();
    const campaigns = (raw.campaigns as { campaigns: Json[] }).campaigns;
    campaigns.push(structuredClone(campaigns[0]));
    expect(() => parseConfig(raw)).toThrow(/duplicate id/);
  });
});
