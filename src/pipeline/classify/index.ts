import type { ContextSignal } from "@/core/contracts";
import { heuristicClassifier } from "./heuristic";
import { classifyWithLlm } from "./llm";
import type { ClassifyContext, ClassifyInput } from "./types";

export type { Classifier, ClassifyContext, ClassifyInput } from "./types";

export const NO_PROVIDER_REASON = "no LLM provider configured";
export const LLM_DISABLED_REASON = "LLM tier turned off in config/app.json";

/**
 * Tier router: the heuristic always runs (fast baseline); the LLM, when
 * enabled and configured, enriches it. Callers never see which path ran
 * except through `source`, `model` and `fallbackReason`.
 */
export async function classifyPage(input: ClassifyInput, ctx: ClassifyContext): Promise<ContextSignal> {
  const baseline = await heuristicClassifier.classify(input, ctx);
  if (!ctx.config.app.llmEnabled) return { ...baseline, fallbackReason: LLM_DISABLED_REASON };
  if (!ctx.provider) return { ...baseline, fallbackReason: NO_PROVIDER_REASON };
  return classifyWithLlm(input, baseline, ctx.provider, ctx);
}
