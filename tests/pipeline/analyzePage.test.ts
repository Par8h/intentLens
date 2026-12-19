import { describe, expect, it } from "vitest";
import { MemoryLruStore } from "@/pipeline/cache";
import { AnalyzeError, analyzePage, pastedTextInput, type AnalyzeDeps } from "@/pipeline/analyzePage";
import { bundledSamples, type SampleSource } from "@/pipeline/samples";
import { config, stepClock } from "./helpers";

function deps(samples: SampleSource = bundledSamples, overrides: Partial<AnalyzeDeps> = {}): AnalyzeDeps {
  const now = stepClock();
  return { config, cache: new MemoryLruStore(50, now), samples, now, ...overrides };
}

const noFixtures: SampleSource = { getSample: bundledSamples.getSample, fixtureFor: () => null };

describe("analyzePage with a sample id", () => {
  it("serves the fixture as a hit, then the cache", async () => {
    const d = deps();
    const first = await analyzePage({ sampleId: "goa-beach-stays" }, d);
    expect(first.cache).toBe("hit");
    expect(first.signal.source).toBe("fixture");
    expect(first.signal.model).toBe("heuristic");
    const second = await analyzePage({ sampleId: "goa-beach-stays" }, d);
    expect(second.cache).toBe("hit");
    expect(second.signal).toBe(first.signal);
  });

  it("runs the heuristic (a miss) when the fixture is missing or invalid", async () => {
    const d = deps(noFixtures);
    const res = await analyzePage({ sampleId: "cricket-final-recap" }, d);
    expect(res.cache).toBe("miss");
    expect(res.signal.source).toBe("heuristic");
    expect(res.signal.ttlSeconds).toBe(config.app.cache.ttlSecondsBySection.sports);
    expect((await analyzePage({ sampleId: "cricket-final-recap" }, d)).cache).toBe("hit");
  });

  it("caches under the normalised URL so later URL lookups share the entry", async () => {
    const d = deps();
    await analyzePage({ sampleId: "goa-beach-stays" }, d);
    expect(await d.cache.get("https://example-travelnotes.com/goa/beach-stays-december-compared")).toBeDefined();
  });

  it("rejects an unknown sample with NOT_FOUND", async () => {
    await expect(analyzePage({ sampleId: "nope" }, deps())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("analyzePage with pasted text", () => {
  it("hashes the text into a stable id and classifies it", async () => {
    const d = deps();
    const res = await analyzePage({ text: "Our guide to the best index fund SIP for beginners." }, d);
    expect(res.cache).toBe("miss");
    expect(res.signal.url).toMatch(/^text:[0-9A-F]{8}$/);
    expect(res.signal.domain).toBe("(pasted text)");
    expect(res.signal.title).toBe("Pasted text");
    expect(res.latencyMs).toBeGreaterThan(0);
    const again = await analyzePage({ text: "  Our guide to the best index fund SIP for beginners.  " }, d);
    expect(again.cache).toBe("hit");
  });

  it("gives different ids to different titles", () => {
    expect(pastedTextInput("same", "One").url).not.toBe(pastedTextInput("same", "Two").url);
  });

  it("rejects empty and oversized text with BAD_INPUT", async () => {
    await expect(analyzePage({ text: "   " }, deps())).rejects.toBeInstanceOf(AnalyzeError);
    const tooLong = "a".repeat(config.app.maxTextChars + 1);
    await expect(analyzePage({ text: tooLong }, deps())).rejects.toMatchObject({ code: "BAD_INPUT" });
  });
});
