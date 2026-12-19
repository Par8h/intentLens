import { describe, expect, it } from "vitest";
import { parseBrief, splitClauses } from "@/core/briefRules";
import type { DealsConfig } from "@/core/configSchemas";
import { dealId } from "@/core/deals";
import { config } from "./helpers";

const parse = (brief: string, deals: DealsConfig = config.deals) => parseBrief(brief, config.taxonomy, deals);

describe("splitClauses", () => {
  it("splits at punctuation and before negation cues, marking negated clauses", () => {
    expect(splitClauses("Goa hotels, ready to book but nothing near news", config.deals.brief.negationCues)).toEqual([
      { text: "goa hotels", negated: false },
      { text: "ready to book but", negated: false },
      { text: "nothing near news", negated: true },
    ]);
  });

  it("does not treat a cue inside a word as negation", () => {
    expect(splitClauses("notebook buyers", ["not", "no"])).toEqual([{ text: "notebook buyers", negated: false }]);
  });
});

describe("parseBrief", () => {
  it("turns the demo travel brief into categories, intent, geo and a cautious limit", () => {
    const r = parse("Readers in India comparing Goa hotels or flights, ready to book, nothing near news");
    expect(r.recognised).toBe(true);
    expect(r.rules).toEqual({
      categories: ["travel.air", "travel.hotels"],
      intentStages: ["comparison", "purchase_ready"],
      maxSuitability: "low_risk",
      geo: ["IND"],
    });
    expect(r.notes).toContain('Suitability up to low_risk: "nothing near news"');
    expect(r.notes.some((n) => n.startsWith("Not used for targeting"))).toBe(true);
  });

  it("never targets a negated topic", () => {
    const r = parse("Cricket fans, avoid news");
    expect(r.rules.categories).toEqual(["sports.cricket"]);
    expect(r.rules.categories).not.toContain("news");
  });

  it("uses a whole tier1 only when no sub-category of it was named", () => {
    expect(parse("Travel lovers").rules.categories).toEqual(["travel"]);
    expect(parse("Travel lovers looking at a hotel").rules.categories).toEqual(["travel.hotels"]);
  });

  it("ignores taxonomy words too common in a brief", () => {
    expect(parse("Readers over 30 in the UK").rules).toMatchObject({ categories: [], geo: ["GBR"] });
  });

  it("expands funnel phrases to several stages and resolves disagreeing risk words to the safer tier", () => {
    const r = parse("Lower funnel phone buyers, news is fine but brand safe");
    expect(r.rules.intentStages).toEqual(["comparison", "purchase_ready"]);
    expect(r.rules.maxSuitability).toBe("low_risk");
    const laptops = parse("Laptop shoppers, news is fine").rules;
    expect(laptops.maxSuitability).toBe("medium_risk");
    // A risk preference is not a target: "news is fine" must not add the news category.
    expect(laptops.categories).toEqual(["technology.laptops"]);
  });

  it("caps categories at maxCategories and says so", () => {
    const deals = { ...config.deals, brief: { ...config.deals.brief, maxCategories: 1 } };
    const r = parse("hotel and flight and recipe readers", deals);
    expect(r.rules.categories).toHaveLength(1);
    expect(r.notes.some((n) => n.startsWith("Kept the 1 strongest"))).toBe(true);
  });

  it("covers the finance example: two sub-categories, research intent, brand safe", () => {
    expect(parse("People researching index funds and credit cards, brand safe").rules).toEqual({
      categories: ["finance.credit", "finance.investing"],
      intentStages: ["research"],
      maxSuitability: "low_risk",
      geo: [],
    });
  });

  it("reports an unrelated brief as unrecognised with the default limit", () => {
    const r = parse("Hello there, lovely weather");
    expect(r.recognised).toBe(false);
    expect(r.rules).toEqual({ categories: [], intentStages: [], maxSuitability: "low_risk", geo: [] });
  });

  it("is deterministic: the same brief gives the same deal id", () => {
    const brief = "Singapore readers researching index funds";
    expect(dealId(parse(brief).rules)).toBe(dealId(parse(brief).rules));
  });
});
