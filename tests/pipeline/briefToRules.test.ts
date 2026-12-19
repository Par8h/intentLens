import { describe, expect, it } from "vitest";
import { BriefResponseSchema } from "@/core/featureContracts";
import { LLM_DISABLED_REASON, NO_PROVIDER_REASON } from "@/pipeline/classify";
import { briefToRules, type BriefDeps } from "@/pipeline/briefToRules";
import { briefOutputSchema } from "@/pipeline/briefPrompt";
import { PipelineInputError } from "@/pipeline/inputError";
import { mockProvider } from "@/pipeline/providers/mock";
import { LlmError } from "@/pipeline/providers/types";
import { FixedWindowLimiter } from "@/pipeline/rateLimit";
import { config, stepClock } from "./helpers";

const BRIEF = "Readers in India comparing Goa hotels, ready to book";

function deps(o: Partial<BriefDeps> = {}): BriefDeps {
  return { config, provider: null, limiter: new FixedWindowLimiter(100, 600, stepClock()), ...o };
}

const aiAnswer = {
  categories: ["travel", "travel.hotels"],
  intentStages: ["purchase_ready", "comparison"],
  maxSuitability: "low_risk",
  geo: ["IND"],
  notes: [" Hotels: \"Goa hotels\" ", ""],
};

describe("briefToRules", () => {
  it("uses the AI answer, collapsing a tier1 and its sub-categories", async () => {
    const provider = mockProvider(() => JSON.stringify(aiAnswer), "model-x");
    const r = BriefResponseSchema.parse(await briefToRules(BRIEF, "ip", deps({ provider })));
    expect(r).toMatchObject({ source: "llm", model: "model-x", recognised: true });
    expect(r.rules).toEqual({ categories: ["travel"], intentStages: ["comparison", "purchase_ready"], maxSuitability: "low_risk", geo: ["IND"] });
    expect(r.notes).toEqual(['Hotels: "Goa hotels"']);
    expect(r.fallbackReason).toBeUndefined();
    expect(provider.calls[0].prompt).toContain(BRIEF);
  });

  it("counts a risk-only answer as recognised, like the built-in parser", async () => {
    const riskOnly = { categories: [], intentStages: [], maxSuitability: "medium_risk", geo: [], notes: [] };
    const provider = mockProvider(() => JSON.stringify(riskOnly));
    expect((await briefToRules("news is fine", "ip", deps({ provider }))).recognised).toBe(true);
    const nothing = mockProvider(() => JSON.stringify({ ...riskOnly, maxSuitability: "low_risk" }));
    expect((await briefToRules("hello", "ip", deps({ provider: nothing }))).recognised).toBe(false);
  });

  it("falls back to the built-in parser when the model invents a category", async () => {
    const provider = mockProvider(() => JSON.stringify({ ...aiAnswer, categories: ["travel.space"] }));
    const r = await briefToRules(BRIEF, "ip", deps({ provider }));
    expect(r.source).toBe("heuristic");
    expect(r.fallbackReason).toMatch(/^mock unavailable/);
    expect(r.rules.categories).toEqual(["travel.hotels"]);
  });

  it("falls back on a provider error, with the reason", async () => {
    const provider = mockProvider(() => {
      throw new LlmError("timeout", "timed out");
    });
    const r = await briefToRules(BRIEF, "ip", deps({ provider }));
    expect(r).toMatchObject({ source: "heuristic", fallbackReason: "mock unavailable (timed out); used the built-in parser" });
  });

  it("uses the built-in parser with no provider or with the LLM tier off", async () => {
    expect((await briefToRules(BRIEF, "ip", deps())).fallbackReason).toBe(NO_PROVIDER_REASON);
    const off = { ...config, app: { ...config.app, llmEnabled: false } };
    const provider = mockProvider(() => JSON.stringify(aiAnswer));
    expect((await briefToRules(BRIEF, "ip", deps({ config: off, provider }))).fallbackReason).toBe(LLM_DISABLED_REASON);
    expect(provider.calls).toHaveLength(0);
  });

  it("counts AI calls against the rate limit and falls back once it is reached", async () => {
    const provider = mockProvider(() => JSON.stringify(aiAnswer));
    const d = deps({ provider, limiter: new FixedWindowLimiter(1, 600, stepClock()) });
    expect((await briefToRules(BRIEF, "ip", d)).source).toBe("llm");
    const second = await briefToRules(BRIEF, "ip", d);
    expect(second.source).toBe("heuristic");
    expect(second.fallbackReason).toMatch(/AI limit reached/);
    expect(provider.calls).toHaveLength(1);
  });

  it.each([["an empty brief", "   "], ["an over-long brief", "x".repeat(config.deals.brief.maxChars + 1)]])(
    "rejects %s",
    async (_label, brief) => {
      await expect(briefToRules(brief, "ip", deps())).rejects.toBeInstanceOf(PipelineInputError);
    },
  );

  it("never lets the model ask for blocked pages", () => {
    expect(briefOutputSchema(config.taxonomy, config.deals).safeParse({ ...aiAnswer, maxSuitability: "blocked" }).success).toBe(false);
  });
});
