import { describe, expect, it } from "vitest";
import { ContextSignalSchema } from "@/core/contracts";
import { domainFallbackSignal } from "@/core/domainFallback";
import { config } from "./helpers";

const page = { url: "https://unseen.example/a", normalizedUrl: "https://unseen.example/a", domain: "unseen.example" };
const at = "2026-12-19T10:00:00.000Z";

describe("domainFallbackSignal", () => {
  it("builds a schema-valid, cautious signal from config", () => {
    const s = domainFallbackSignal(page, at, config.auction, config.taxonomy);
    expect(ContextSignalSchema.parse(s)).toEqual(s);
    const fb = config.auction.domainFallback;
    expect(s.source).toBe("domain_fallback");
    expect(s.categories[0]).toMatchObject({ id: fb.categoryId, confidence: fb.confidence });
    expect(s.intent.stage).toBe(fb.intentStage);
    expect(s.suitability.tier).toBe(fb.suitability);
    expect(s.ttlSeconds).toBe(fb.ttlSeconds);
    expect(s.fallbackReason).toContain("unseen.example");
    expect(s.processedAt).toBe(at);
  });

  it("fails loudly on an unknown category id", () => {
    const auction = { ...config.auction, domainFallback: { ...config.auction.domainFallback, categoryId: "nope.nope" } };
    expect(() => domainFallbackSignal(page, at, auction, config.taxonomy)).toThrow(/nope\.nope/);
  });
});
