import { describe, expect, it } from "vitest";
import { ContextSignalSchema } from "@/core/contracts";
import { classifyPage, LLM_DISABLED_REASON, NO_PROVIDER_REASON } from "@/pipeline/classify";
import { classifyHeuristic } from "@/pipeline/classify/heuristic";
import { classifyWithLlm } from "@/pipeline/classify/llm";
import { truncateForLlm } from "@/pipeline/classify/llmPrompt";
import { llmOutputSchema, providerJsonSchema } from "@/pipeline/classify/llmSchema";
import { LlmError } from "@/pipeline/providers/types";
import { mockProvider } from "@/pipeline/providers/mock";
import { config, ctx, textInput } from "./helpers";

const input = textInput("A guide to diabetes-friendly meal planning with low sugar breakfasts and lunches.", "Diabetes meals");

const good = {
  summary: "Meal ideas for people managing diabetes.",
  categories: [
    { id: "health.conditions", confidence: 0.9 },
    { id: "food.recipes", confidence: 1.4 },
    { id: "health.conditions", confidence: 0.2 },
  ],
  keywords: ["Diabetes", "diabetes", "low sugar", " "],
  entities: [{ name: "Kerala", type: "place" }],
  sentiment: "positive",
  sentimentScore: 3,
  intent: { stage: "inspiration", confidence: 0.7, rationale: "Lists meal ideas." },
  suitability: { tier: "low_risk", flags: [], rationale: "Everyday health content." },
};

describe("classifyWithLlm", () => {
  it("merges model fields over the heuristic, with taxonomy names and recomputed sensitivity", async () => {
    const c = ctx();
    const baseline = classifyHeuristic(input, c);
    const provider = mockProvider(() => JSON.stringify(good), "model-x");
    const signal = await classifyWithLlm(input, baseline, provider, { ...c, provider });
    expect(ContextSignalSchema.parse(signal)).toBeTruthy();
    expect(signal.source).toBe("llm");
    expect(signal.model).toBe("model-x");
    expect(signal.fallbackReason).toBeUndefined();
    expect(signal.categories.map((x) => x.id)).toEqual(["food.recipes", "health.conditions"]);
    expect(signal.categories[0]).toMatchObject({ confidence: 1, tier1: "food" });
    expect(signal.keywords).toEqual(["diabetes", "low sugar"]);
    expect(signal.sentimentScore).toBe(1);
    expect(signal.sensitive.isSensitive).toBe(true);
    expect(signal.quality).toEqual(baseline.quality);
    expect(signal.ttlSeconds).toBe(config.app.cache.ttlSecondsBySection.food);
  });

  it("sends a prompt holding the taxonomy and the truncated text", async () => {
    const long = textInput(`${"word ".repeat(5000)}END`, "Long");
    const provider = mockProvider(() => JSON.stringify(good));
    await classifyWithLlm(long, classifyHeuristic(long, ctx()), provider, ctx());
    const { prompt, options } = provider.calls[0];
    expect(prompt).toContain("travel.destinations");
    expect(prompt).not.toContain("END");
    expect(prompt).toContain("[truncated]");
    expect(options.timeoutMs).toBe(config.app.llm.timeoutMs);
    expect(JSON.stringify(options.jsonSchema)).not.toMatch(/"(minimum|maximum|\$schema)"/);
  });

  it.each([
    ["bad JSON", () => "not json at all"],
    ["wrong shape", () => JSON.stringify({ summary: "x" })],
    ["unknown category ids", () => JSON.stringify({ ...good, categories: [{ id: "made.up", confidence: 1 }] })],
    ["empty categories", () => JSON.stringify({ ...good, categories: [] })],
    ["a provider error", () => Promise.reject(new LlmError("quota", "quota or rate limit reached (HTTP 429)"))],
    ["an unexpected error", () => Promise.reject(new Error("boom"))],
  ])("falls back to the heuristic on %s", async (_label, respond) => {
    const baseline = classifyHeuristic(input, ctx());
    const provider = mockProvider(respond as () => string);
    const signal = await classifyWithLlm(input, baseline, provider, ctx());
    expect(signal.source).toBe("heuristic");
    expect(signal.categories).toEqual(baseline.categories);
    expect(signal.fallbackReason).toMatch(/^mock labels unavailable \(.+\); used the built-in classifier$/);
  });
});

describe("classifyPage router", () => {
  it("says no provider is configured when there is none", async () => {
    const signal = await classifyPage(input, ctx());
    expect(signal.source).toBe("heuristic");
    expect(signal.fallbackReason).toBe(NO_PROVIDER_REASON);
    expect(NO_PROVIDER_REASON).toBe("no LLM provider configured");
  });

  it("uses the provider when one is configured", async () => {
    const provider = mockProvider(() => JSON.stringify(good));
    expect((await classifyPage(input, { ...ctx(), provider })).source).toBe("llm");
  });

  it("skips the provider when the tier is off in config", async () => {
    const provider = mockProvider(() => JSON.stringify(good));
    const off = { ...ctx(), provider, config: { ...config, app: { ...config.app, llmEnabled: false } } };
    const signal = await classifyPage(input, off);
    expect(signal.fallbackReason).toBe(LLM_DISABLED_REASON);
    expect(provider.calls).toHaveLength(0);
  });
});

describe("llm helpers", () => {
  it("truncates at a word boundary", () => {
    expect(truncateForLlm("short", 100)).toBe("short");
    expect(truncateForLlm("aaaa ".repeat(20), 47)).toBe(`${"aaaa ".repeat(8)}aaaa [truncated]`);
  });

  it("builds a closed JSON schema restricted to taxonomy ids", () => {
    const json = JSON.stringify(providerJsonSchema(llmOutputSchema(config.taxonomy)));
    expect(json).toContain('"additionalProperties":false');
    expect(json).toContain("news.business");
  });
});
