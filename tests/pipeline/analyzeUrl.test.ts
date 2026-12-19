import { describe, expect, it, vi } from "vitest";
import { analyzePage } from "@/pipeline/analyzePage";
import { FetchError } from "@/pipeline/fetchPage";
import { mockProvider } from "@/pipeline/providers/mock";
import { FixedWindowLimiter } from "@/pipeline/rateLimit";
import { analyzeDeps, config, stepClock } from "./helpers";

const article = `<html lang="en"><head><title>Best budget phones</title></head><body><article><h1>Best budget phones under 15000</h1>
<p>${"We compare budget smartphone deals on battery, camera and price so you can buy the right phone today. ".repeat(12)}</p></article></body></html>`;
const fetchOk = () => vi.fn(async (url: string) => ({ url, html: article, contentType: "text/html" }));

describe("analyzePage with a URL", () => {
  it("fetches, extracts and classifies on a miss, then serves the cache under the normalised URL", async () => {
    const fetchHtml = fetchOk();
    const d = analyzeDeps({ fetchHtml });
    const first = await analyzePage({ url: "https://Tech.example.com/phones/?utm_source=x" }, d);
    expect(first.cache).toBe("miss");
    expect(first.signal.source).toBe("heuristic");
    expect(first.signal.fallbackReason).toBe("no LLM provider configured");
    expect(first.signal.normalizedUrl).toBe("https://tech.example.com/phones");
    expect(first.signal.domain).toBe("tech.example.com");
    expect(first.signal.title).toMatch(/budget phones/i);
    expect(first.signal.categories[0].tier1).toBe("technology");
    const again = await analyzePage({ url: "https://tech.example.com/phones#reviews" }, d);
    expect(again.cache).toBe("hit");
    expect(fetchHtml).toHaveBeenCalledTimes(1);
  });

  it("labels with the LLM when a provider is configured", async () => {
    const provider = mockProvider(() =>
      JSON.stringify({
        summary: "Budget phone deals compared.",
        categories: [{ id: "technology.phones", confidence: 0.95 }],
        keywords: ["budget phone"],
        entities: [],
        sentiment: "positive",
        sentimentScore: 0.4,
        intent: { stage: "purchase_ready", confidence: 0.8, rationale: "Deals and prices." },
        suitability: { tier: "low_risk", flags: [], rationale: "Shopping content." },
      }),
    );
    const res = await analyzePage({ url: "https://tech.example.com/phones" }, analyzeDeps({ fetchHtml: fetchOk(), provider }));
    expect(res.signal.source).toBe("llm");
    expect(res.signal.model).toBe("mock-model");
  });

  it("serves a sample's fixture for its URL without fetching", async () => {
    const fetchHtml = fetchOk();
    const res = await analyzePage({ url: "https://example-travelnotes.com/goa/beach-stays-december-compared?utm_medium=x" }, analyzeDeps({ fetchHtml }));
    expect(res.cache).toBe("hit");
    expect(res.signal.source).toBe("fixture");
    expect(fetchHtml).not.toHaveBeenCalled();
  });

  it("maps fetch and extraction failures to their codes", async () => {
    const blocked = analyzeDeps({ fetchHtml: () => Promise.reject(new FetchError("BAD_INPUT", "That address is not allowed")) });
    await expect(analyzePage({ url: "http://127.0.0.1/" }, blocked)).rejects.toMatchObject({ code: "BAD_INPUT" });
    const empty = analyzeDeps({ fetchHtml: async (url) => ({ url, html: "<html><body><div id=app></div></body></html>", contentType: "text/html" }) });
    await expect(analyzePage({ url: "https://spa.example.com/" }, empty)).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });

  it("rejects a malformed URL and respects allowLiveFetch", async () => {
    await expect(analyzePage({ url: "not a url" }, analyzeDeps())).rejects.toMatchObject({ code: "BAD_INPUT" });
    const off = analyzeDeps({ config: { ...config, app: { ...config.app, allowLiveFetch: false } } });
    await expect(analyzePage({ url: "https://tech.example.com/a" }, off)).rejects.toMatchObject({
      code: "BAD_INPUT",
      message: expect.stringContaining("turned off"),
    });
  });
});

describe("rate limit on live analyses", () => {
  it("limits URL and text misses per client but never fixtures or cache hits", async () => {
    const now = stepClock();
    const fetchHtml = fetchOk();
    const d = analyzeDeps({ now, fetchHtml, limiter: new FixedWindowLimiter(2, 600, now) });
    await analyzePage({ url: "https://tech.example.com/one" }, d, "1.1.1.1");
    await analyzePage({ text: "Some pasted words about index funds." }, d, "1.1.1.1");
    await expect(analyzePage({ url: "https://tech.example.com/two" }, d, "1.1.1.1")).rejects.toMatchObject({
      code: "RATE_LIMITED",
      message: expect.stringContaining("10 minutes"),
    });
    // Free paths still work for the same client.
    expect((await analyzePage({ url: "https://tech.example.com/one" }, d, "1.1.1.1")).cache).toBe("hit");
    expect((await analyzePage({ sampleId: "goa-beach-stays" }, d, "1.1.1.1")).cache).toBe("hit");
    // Another client has its own window.
    expect((await analyzePage({ url: "https://tech.example.com/two" }, d, "2.2.2.2")).cache).toBe("miss");
    expect(fetchHtml).toHaveBeenCalledTimes(2);
  });
});
