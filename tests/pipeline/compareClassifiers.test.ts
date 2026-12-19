import { describe, expect, it } from "vitest";
import { CompareResponseSchema } from "@/core/featureContracts";
import { AnalyzeError } from "@/pipeline/analyzePage";
import { LLM_DISABLED_REASON, NO_PROVIDER_REASON } from "@/pipeline/classify";
import { classifyHeuristic } from "@/pipeline/classify/heuristic";
import { compareClassifiers } from "@/pipeline/compareClassifiers";
import { mockProvider } from "@/pipeline/providers/mock";
import { FixedWindowLimiter } from "@/pipeline/rateLimit";
import { getSample } from "@/pipeline/samples";
import { analyzeDeps, config, ctx, textInput } from "./helpers";

const TEXT = "A detailed guide to choosing an index fund: compare expense ratios, tracking error and fund houses before you invest. ".repeat(4);

const llmJson = JSON.stringify({
  summary: "How to pick an index fund.",
  categories: [{ id: "finance.investing", confidence: 0.9 }],
  keywords: ["index fund", "expense ratio"],
  entities: [],
  sentiment: "neutral",
  sentimentScore: 0,
  intent: { stage: "comparison", confidence: 0.8, rationale: "Compares funds." },
  suitability: { tier: "low_risk", flags: [], rationale: "Personal finance." },
});

describe("compareClassifiers", () => {
  it("compares a sample's fresh heuristic label with its pre-computed LLM fixture, with no key", async () => {
    const deps = analyzeDeps();
    const res = CompareResponseSchema.parse(await compareClassifiers({ sampleId: "goa-beach-stays" }, deps));
    expect(res.heuristic.source).toBe("heuristic");
    expect(res.llmFrom).toBe("fixture");
    expect(res.llm?.model).toBeTruthy();
    expect(res.agreement?.total).toBe(6);
    expect(res.fields.length).toBeGreaterThan(0);
  });

  it("treats a sample's own URL like the sample: no fetch, no rate-limit charge", async () => {
    const limiter = new FixedWindowLimiter(1, 600);
    const deps = analyzeDeps({ limiter });
    const url = getSample("goa-beach-stays")!.url;
    await compareClassifiers({ url }, deps, "ip");
    await compareClassifiers({ url }, deps, "ip");
    expect((await compareClassifiers({ url }, deps, "ip")).llmFrom).toBe("fixture");
  });

  it("explains why there is no LLM side when no provider is configured", async () => {
    const res = await compareClassifiers({ text: TEXT }, analyzeDeps());
    expect(res).toMatchObject({ llm: null, llmFrom: null, llmUnavailableReason: NO_PROVIDER_REASON, fields: [], agreement: null });
  });

  it("says when the LLM tier is turned off in config", async () => {
    const off = { ...config, app: { ...config.app, llmEnabled: false } };
    const res = await compareClassifiers({ text: TEXT }, analyzeDeps({ config: off, provider: mockProvider(() => llmJson) }));
    expect(res.llmUnavailableReason).toBe(LLM_DISABLED_REASON);
  });

  it("labels pasted text live with the provider and does not write the cache", async () => {
    const deps = analyzeDeps({ provider: mockProvider(() => llmJson, "model-x") });
    const res = await compareClassifiers({ text: TEXT }, deps);
    expect(res.llmFrom).toBe("live");
    expect(res.llm?.model).toBe("model-x");
    expect(res.fields.find((f) => f.field === "intent")?.llm).toBe("comparison");
    expect(await deps.cache.get(res.heuristic.normalizedUrl)).toBeUndefined();
  });

  it("reuses a cached LLM label instead of calling the model", async () => {
    const provider = mockProvider(() => llmJson);
    const deps = analyzeDeps({ provider });
    const first = await compareClassifiers({ text: TEXT }, deps);
    await deps.cache.set(first.heuristic.normalizedUrl, first.llm!, 60);
    const second = await compareClassifiers({ text: TEXT }, deps);
    expect(second.llmFrom).toBe("cache");
    expect(provider.calls).toHaveLength(1);
  });

  it("falls back with the provider's reason when the model fails", async () => {
    const deps = analyzeDeps({ provider: mockProvider(() => "not json") });
    const res = await compareClassifiers({ text: TEXT }, deps);
    expect(res.llm).toBeNull();
    expect(res.llmUnavailableReason).toMatch(/mock labels unavailable/);
  });

  it("counts pasted text against the rate limit", async () => {
    const deps = analyzeDeps({ limiter: new FixedWindowLimiter(1, 600) });
    await compareClassifiers({ text: TEXT }, deps, "ip");
    await expect(compareClassifiers({ text: TEXT }, deps, "ip")).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("rejects an unknown sample", async () => {
    await expect(compareClassifiers({ sampleId: "nope" }, analyzeDeps())).rejects.toBeInstanceOf(AnalyzeError);
  });

  it("heuristic side equals a direct heuristic run on the same text", async () => {
    const res = await compareClassifiers({ text: TEXT, title: "Index funds" }, analyzeDeps());
    const direct = classifyHeuristic(textInput(TEXT, "Index funds"), ctx());
    expect(res.heuristic.intent.stage).toBe(direct.intent.stage);
    expect(res.heuristic.categories.map((c) => c.id)).toEqual(direct.categories.map((c) => c.id));
  });
});
