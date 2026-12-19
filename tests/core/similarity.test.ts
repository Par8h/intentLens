import { describe, expect, it } from "vitest";
import { buildSimilarityIndex, cosine, rankSimilar, tokenize, type SimilarityConfig, type SimilarityDoc } from "@/core/similarity";

const cfg: SimilarityConfig = {
  textWeight: 0.6,
  categoryWeight: 0.4,
  maxResults: 3,
  minScore: 0.05,
  minTermLength: 3,
  sharedTermsShown: 3,
  stopwords: ["the", "and"],
};
const cat = (id: string, confidence = 0.9) => ({ id, name: id, tier1: id.split(".")[0], confidence });

const docs: SimilarityDoc[] = [
  { id: "goa", text: "The beach resort in Goa and the quiet beach huts", categories: [cat("travel.hotels")] },
  { id: "kerala", text: "Kerala beach resort and backwater houseboats", categories: [cat("travel.hotels")] },
  { id: "flight", text: "The airline flight landed and passengers were safe", categories: [cat("travel.air")] },
  { id: "phone", text: "Budget phone deals with long battery life", categories: [cat("tech.phones")] },
];

describe("tokenize", () => {
  it("lowercases, drops short words, digits and stopwords", () => {
    expect(tokenize("The 12 Goa beach, and IT!", { minTermLength: 3, stopwords: new Set(["the", "and"]) })).toEqual(["goa", "beach"]);
  });
});

describe("cosine", () => {
  it("is 1 for the same direction, 0 for disjoint or empty vectors", () => {
    expect(cosine(new Map([["a", 2]]), new Map([["a", 5]]))).toBeCloseTo(1);
    expect(cosine(new Map([["a", 1]]), new Map([["b", 1]]))).toBe(0);
    expect(cosine(new Map(), new Map([["b", 1]]))).toBe(0);
  });
});

describe("rankSimilar", () => {
  const index = buildSimilarityIndex(docs, cfg);

  it("ranks the page sharing words and category first, with the shared words", () => {
    const ranked = rankSimilar(index, "goa", cfg);
    expect(ranked[0].id).toBe("kerala");
    expect(ranked[0].sharedTerms).toEqual(expect.arrayContaining(["beach", "resort"]));
    // Same tier1 only: the category vector still gives the flight page some similarity.
    expect(ranked.map((r) => r.id)).toContain("flight");
    expect(ranked.map((r) => r.id)).not.toContain("phone");
    expect(ranked.map((r) => r.id)).not.toContain("goa");
  });

  it("is deterministic and bounded by maxResults and minScore", () => {
    expect(rankSimilar(index, "goa", cfg)).toEqual(rankSimilar(index, "goa", cfg));
    expect(rankSimilar(index, "goa", { ...cfg, maxResults: 1 })).toHaveLength(1);
    expect(rankSimilar(index, "goa", { ...cfg, minScore: 1 })).toEqual([]);
    for (const r of rankSimilar(index, "goa", cfg)) expect(r.score).toBeLessThanOrEqual(1);
  });

  it("gives words on every page zero weight", () => {
    const same = buildSimilarityIndex(
      [
        { id: "a", text: "common alpha", categories: [] },
        { id: "b", text: "common beta", categories: [] },
      ],
      cfg,
    );
    expect(rankSimilar(same, "a", { ...cfg, minScore: 0 })).toEqual([{ id: "b", score: 0, sharedTerms: [] }]);
  });

  it("returns nothing for an unknown seed", () => {
    expect(rankSimilar(index, "nope", cfg)).toEqual([]);
  });

  it("can rank on categories alone", () => {
    const ranked = rankSimilar(index, "goa", { ...cfg, textWeight: 0 });
    expect(ranked[0]).toMatchObject({ id: "kerala", score: 1 });
  });
});
