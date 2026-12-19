import { ContextSignalSchema, type ContextSignal } from "@/core/contracts";
import { sensitiveCategoriesOf, topCategory } from "@/core/taxonomy";
import { LlmError, type LlmProvider } from "../providers/types";
import { ttlSecondsFor } from "../ttl";
import { buildPrompt } from "./llmPrompt";
import { llmOutputSchema, providerJsonSchema, type LlmOutput } from "./llmSchema";
import type { ClassifyContext, ClassifyInput } from "./types";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (k === "" || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** LLM fields over the heuristic baseline. Names and tier1s come from the taxonomy, never the model. */
function merge(out: LlmOutput, baseline: ContextSignal, input: ClassifyInput, ctx: ClassifyContext): Omit<ContextSignal, "latencyMs" | "model"> {
  const { taxonomy, app } = ctx.config;
  const byId = new Map(taxonomy.categories.map((c) => [c.id, c]));
  const categories = uniqueBy(out.categories, (c) => c.id)
    .flatMap((c) => {
      const cat = byId.get(c.id);
      return cat ? [{ id: cat.id, name: cat.name, tier1: cat.tier1, confidence: clamp(c.confidence, 0, 1) }] : [];
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);
  if (categories.length === 0) throw new LlmError("bad_shape", "no category from the taxonomy");
  const sensitive = sensitiveCategoriesOf(taxonomy, categories);
  const h = taxonomy.heuristic;

  return {
    ...baseline,
    summary: out.summary.trim() || baseline.summary,
    categories,
    keywords: uniqueBy(out.keywords.map((k) => k.trim().toLowerCase()), (k) => k).slice(0, h.maxKeywords),
    entities: uniqueBy(
      out.entities.map((e) => ({ ...e, name: e.name.trim() })),
      (e) => e.name.toLowerCase(),
    ).slice(0, h.maxEntities),
    sentiment: out.sentiment,
    sentimentScore: clamp(out.sentimentScore, -1, 1),
    intent: { stage: out.intent.stage, confidence: clamp(out.intent.confidence, 0, 1), rationale: out.intent.rationale.trim() },
    suitability: { tier: out.suitability.tier, flags: out.suitability.flags.map((f) => f.trim()).filter(Boolean), rationale: out.suitability.rationale.trim() },
    sensitive: { isSensitive: sensitive.length > 0, categories: sensitive },
    source: "llm",
    fallbackReason: undefined,
    ttlSeconds: ttlSecondsFor(app, input.section, topCategory(categories).tier1),
  };
}

/**
 * Tier 2. One prompt, one structured answer, parsed with zod and merged over
 * the heuristic result. Any failure (timeout, quota, bad JSON, unknown ids)
 * returns the heuristic baseline with a fallbackReason instead (D-005).
 */
export async function classifyWithLlm(
  input: ClassifyInput,
  baseline: ContextSignal,
  provider: LlmProvider,
  ctx: ClassifyContext,
): Promise<ContextSignal> {
  const started = ctx.now();
  const { taxonomy, app } = ctx.config;
  try {
    const schema = llmOutputSchema(taxonomy);
    const out = await provider.generateJson(buildPrompt(input, taxonomy, app.llm.maxInputChars), schema, {
      timeoutMs: app.llm.timeoutMs,
      maxOutputTokens: app.llm.maxOutputTokens,
      effort: app.llm.effort,
      jsonSchema: providerJsonSchema(schema),
    });
    const merged = merge(out, baseline, input, ctx);
    return ContextSignalSchema.parse({
      ...merged,
      model: provider.model,
      latencyMs: baseline.latencyMs + Math.max(0, ctx.now() - started),
    });
  } catch (err) {
    const why = err instanceof LlmError ? err.message : "unexpected error";
    return { ...baseline, fallbackReason: `${provider.name} labels unavailable (${why}); used the built-in classifier` };
  }
}
