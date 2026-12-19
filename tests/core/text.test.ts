import { describe, expect, it } from "vitest";
import { clamp, containsPhrase, countPhrase, fnv1a, normalizeText, round } from "@/core/text";

describe("containsPhrase", () => {
  it("matches whole words and phrases", () => {
    const text = normalizeText("Compare the best  Index Funds for a SIP.");
    expect(containsPhrase(text, "index fund")).toBe(true);
    expect(containsPhrase(text, "index funds")).toBe(true);
    expect(containsPhrase(text, "index f")).toBe(false);
    expect(containsPhrase(text, "sip")).toBe(true);
  });

  it("accepts a plain plural but not other suffixes", () => {
    expect(containsPhrase("goa stays", "stay")).toBe(true);
    expect(containsPhrase("lunch boxes", "box")).toBe(true);
    expect(containsPhrase("staying in", "stay")).toBe(false);
  });

  it("does not match inside longer words", () => {
    expect(containsPhrase("wholesale prices", "sale")).toBe(false);
    expect(containsPhrase("in order to cook", "order")).toBe(true);
    expect(containsPhrase("bordering", "order")).toBe(false);
  });

  it("treats padded cues as whole words", () => {
    expect(containsPhrase("ev vs petrol", " vs ")).toBe(true);
    expect(containsPhrase("canvas bag", " vs ")).toBe(false);
    expect(containsPhrase("the best phones", "best ")).toBe(true);
  });

  it("handles regex characters and empty phrases", () => {
    expect(containsPhrase("price (approx) inr", "(approx)")).toBe(true);
    expect(containsPhrase("anything", "   ")).toBe(false);
  });
});

describe("countPhrase", () => {
  it("counts whole-word occurrences", () => {
    expect(countPhrase("goa beach, south goa, goan food", "goa")).toBe(2);
    expect(countPhrase("nothing here", "goa")).toBe(0);
    expect(countPhrase("x", "")).toBe(0);
  });
});

describe("numeric helpers", () => {
  it("rounds half up to the given decimals", () => {
    expect(round(1.005)).toBe(1.01);
    expect(round(4.5976, 3)).toBe(4.598);
  });

  it("clamps", () => {
    expect(clamp(2, 0.5, 1.5)).toBe(1.5);
    expect(clamp(0.1, 0.5, 1.5)).toBe(0.5);
    expect(clamp(1, 0.5, 1.5)).toBe(1);
  });

  it("hashes deterministically to 8 hex chars", () => {
    expect(fnv1a("")).toBe("811C9DC5");
    expect(fnv1a("a")).toBe("E40C292C");
    expect(fnv1a("intentlens")).toBe(fnv1a("intentlens"));
    expect(fnv1a("intentlens")).not.toBe(fnv1a("intentLens"));
  });
});
