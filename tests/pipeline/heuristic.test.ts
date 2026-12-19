import { describe, expect, it } from "vitest";
import { ContextSignalSchema } from "@/core/contracts";
import { topCategory } from "@/core/taxonomy";
import { classifyHeuristic, heuristicClassifier } from "@/pipeline/classify/heuristic";
import { pickCategories, scoreCategories } from "@/pipeline/classify/rules/categories";
import { extractEntities, summarize } from "@/pipeline/classify/rules/extractors";
import { detectIntent } from "@/pipeline/classify/rules/intent";
import { assessQuality } from "@/pipeline/classify/rules/quality";
import { detectSentiment } from "@/pipeline/classify/rules/sentiment";
import { assessSuitability } from "@/pipeline/classify/rules/suitability";
import { ttlSecondsFor } from "@/pipeline/ttl";
import { config, ctx, FIXED_NOW, textInput } from "./helpers";

const { taxonomy, app } = config;
const suit = (text: string, topTier1: string, topConfidence = 0.9) =>
  assessSuitability({ text, topTier1, topConfidence, lowConfidenceThreshold: app.lowConfidenceThreshold }, taxonomy);

describe("categories", () => {
  it("weights title hits and blends share with strength into confidence", () => {
    const scores = scoreCategories("cricket final", "the bowler took a wicket", taxonomy);
    const cricket = scores.find((s) => s.category.id === "sports.cricket");
    expect(cricket?.score).toBe(2 * taxonomy.heuristic.titleWeight + 2);
    const [top] = pickCategories(scores, taxonomy);
    expect(top.id).toBe("sports.cricket");
    expect(top.confidence).toBeGreaterThan(0.45);
  });

  it("caps at maxCategories and drops categories under minCategoryShare", () => {
    const body = "hotel hotel hotel hotel hotel flight recipe";
    const cats = pickCategories(scoreCategories("", body, taxonomy), taxonomy);
    expect(cats.map((c) => c.id)).toEqual(["travel.hotels"]);
  });

  it("falls back to the configured category at low confidence when nothing matches", () => {
    const cats = pickCategories(scoreCategories("", "zzz qqq", taxonomy), taxonomy);
    expect(cats).toEqual([
      expect.objectContaining({ id: taxonomy.heuristic.fallbackCategoryId, confidence: taxonomy.heuristic.fallbackConfidence }),
    ]);
  });
});

describe("intent", () => {
  it("returns none when there are fewer cues than minIntentHits", () => {
    expect(detectIntent("", "the match ended", taxonomy).stage).toBe("none");
    const one = detectIntent("", "a short guide", taxonomy);
    expect(one.stage).toBe("none");
    expect(one.rationale).toMatch(/Too few/);
  });

  it("picks the stage with the most cues and names them", () => {
    const i = detectIntent("phone sale", "discount ends sunday, add to cart, best price today", taxonomy);
    expect(i.stage).toBe("purchase_ready");
    expect(i.rationale).toMatch(/"sale"/);
    expect(i.confidence).toBeGreaterThan(0);
  });
});

describe("sentiment", () => {
  it("applies the configured cut-offs", () => {
    expect(detectSentiment("a great stunning delicious win", taxonomy).sentiment).toBe("positive");
    expect(detectSentiment("panic and fear after the crisis", taxonomy).sentiment).toBe("negative");
    expect(detectSentiment("the meeting is on tuesday", taxonomy)).toEqual({ sentiment: "neutral", sentimentScore: 0 });
  });
});

describe("suitability", () => {
  it("treats 'crash' as a risk in news but not in sports or finance", () => {
    expect(suit("the bus crash left many hurt", "news").tier).toBe("medium_risk");
    const sports = suit("a batting crash in the final overs", "sports");
    expect(sports.tier).toBe("low_risk");
    expect(sports.rationale).toMatch(/Ignored in a sports context: crash/);
    expect(suit("a market crash wiped out gains", "finance").tier).toBe("low_risk");
  });

  it("takes the highest tier among risk terms", () => {
    const s = suit("people were evacuated after an explosion", "news");
    expect(s.tier).toBe("high_risk");
    expect(s.flags).toEqual(["explosion", "evacuated"]);
  });

  it("raises one tier on low topic confidence, never to blocked", () => {
    const low = suit("nothing risky here", "news", 0.1);
    expect(low.tier).toBe("medium_risk");
    expect(low.flags).toContain("low topic confidence");
    expect(suit("a fatal accident", "news", 0.1).tier).toBe("high_risk");
  });
});

describe("quality", () => {
  it("penalises short text", () => {
    const q = assessQuality("Too short to judge.", taxonomy);
    expect(q.score).toBeLessThan(50);
    expect(q.signals.some((s) => s.startsWith("short"))).toBe(true);
  });

  it("rewards length, headings and lists", () => {
    const long = Array.from({ length: 220 }, () => "word").join(" ");
    const body = `Overview\n\n${long}.\n\n- first point\n- second point`;
    const q = assessQuality(body, taxonomy);
    const r = taxonomy.qualityRules;
    expect(q.score).toBe(Math.min(100, r.baseScore + r.lengthPoints + r.headingBonus + r.listBonus));
    expect(q.signals).toEqual(expect.arrayContaining(["section headings or labels", "list formatting"]));
  });
});

describe("summary and entities", () => {
  it("summary is the first sentence, cut on a word boundary when long", () => {
    expect(summarize("First one. Second one.", taxonomy)).toBe("First one.");
    const long = summarize(`${"word ".repeat(100)}end.`, taxonomy);
    expect(long.length).toBeLessThanOrEqual(taxonomy.heuristic.summaryMaxChars + 3);
    expect(long.endsWith("...")).toBe(true);
  });

  it("skips sentence-initial capitals and types places after a preposition", () => {
    const e = extractEntities("The flight left from Pune. Officials thanked Asha Rao in Pune.", taxonomy);
    expect(e).toEqual([
      { name: "Pune", type: "place" },
      { name: "Asha Rao", type: "other" },
    ]);
  });
});

describe("classifyHeuristic", () => {
  it("always returns a schema-valid signal, even for text with no matches", () => {
    const s = classifyHeuristic(textInput("Lorem ipsum dolor sit amet."), ctx());
    expect(() => ContextSignalSchema.parse(s)).not.toThrow();
    expect(s.source).toBe("heuristic");
    expect(s.suitability.flags).toContain("low topic confidence");
    expect(s.entities).toEqual([]);
  });

  it("caps keywords at 12 and uses the injected clock", async () => {
    const body = taxonomy.categories.flatMap((c) => c.keywords).join(". ");
    const s = await heuristicClassifier.classify(textInput(body), ctx());
    expect(s.keywords.length).toBeLessThanOrEqual(12);
    expect(s.categories.length).toBeLessThanOrEqual(3);
    expect(s.processedAt).toBe(new Date(FIXED_NOW).toISOString());
    expect(s.latencyMs).toBe(1);
  });

  it("is deterministic for the same input and clock", () => {
    const input = textInput("Best hotel deals in Goa: book now before the sale ends.", "Goa hotels");
    expect(classifyHeuristic(input, ctx())).toEqual(classifyHeuristic(input, ctx()));
    expect(topCategory(classifyHeuristic(input, ctx()).categories).id).toBe("travel.hotels");
  });
});

describe("ttlSecondsFor", () => {
  it("prefers section, then tier1, then default", () => {
    const t = app.cache.ttlSecondsBySection;
    expect(ttlSecondsFor(app, "news", "travel")).toBe(t.news);
    expect(ttlSecondsFor(app, "unknown-section", "food")).toBe(t.food);
    expect(ttlSecondsFor(app, undefined, "autos")).toBe(t.default);
  });
});
