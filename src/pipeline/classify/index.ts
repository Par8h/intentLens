import { heuristicClassifier } from "./heuristic";
import type { ClassifyContext, ClassifyInput } from "./types";
import type { ContextSignal } from "@/core/contracts";

export type { Classifier, ClassifyContext, ClassifyInput } from "./types";

/**
 * Tier router. Phase 2 has the heuristic tier only; Phase 3 adds the LLM tier
 * here (merge over the heuristic, fall back with a reason) without changing callers.
 */
export async function classifyPage(input: ClassifyInput, ctx: ClassifyContext): Promise<ContextSignal> {
  return heuristicClassifier.classify(input, ctx);
}
