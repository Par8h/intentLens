import { compareSignals } from "@/core/compareSignals";
import type { ContextSignal } from "@/core/contracts";
import type { CompareResponse, LlmOrigin } from "@/core/featureContracts";
import { chargeLiveAnalysis, defaultDeps, fetchInput, planFor, type AnalyzeDeps, type AnalyzeInput } from "./analyzePage";
import { LLM_DISABLED_REASON, NO_PROVIDER_REASON } from "./classify";
import { classifyHeuristic } from "./classify/heuristic";
import { classifyWithLlm } from "./classify/llm";
import type { ClassifyContext, ClassifyInput } from "./classify/types";
import { sampleToInput } from "./sampleInput";

type LlmSide = { signal: ContextSignal; from: LlmOrigin } | { signal: null; reason: string };

/** Committed fixtures were labelled by an LLM when they carry a model name (D-015). */
function fixtureLlm(sampleId: string | undefined, deps: AnalyzeDeps): ContextSignal | null {
  const fixture = sampleId ? deps.samples.fixtureFor(sampleId) : null;
  return fixture?.model ? fixture : null;
}

async function resolveInput(input: AnalyzeInput, deps: AnalyzeDeps, clientIp: string): Promise<{ classify: ClassifyInput; sampleId?: string }> {
  const plan = planFor(input, deps);
  if (plan.kind === "sample") return { classify: plan.classify, sampleId: plan.sampleId };
  if (plan.kind === "url" && plan.sampleId) {
    // A sample's own URL: its text is bundled, so no fetch and no rate-limit charge.
    const sample = deps.samples.getSample(plan.sampleId);
    if (sample) return { classify: sampleToInput(sample), sampleId: sample.id };
  }
  chargeLiveAnalysis(deps, clientIp);
  return { classify: plan.kind === "url" ? await fetchInput(plan, deps) : plan.classify };
}

async function llmSide(classify: ClassifyInput, baseline: ContextSignal, sampleId: string | undefined, deps: AnalyzeDeps, ctx: ClassifyContext): Promise<LlmSide> {
  const fixture = fixtureLlm(sampleId, deps);
  if (fixture) return { signal: fixture, from: "fixture" };
  const cached = await deps.cache.get(classify.normalizedUrl);
  if (cached?.source === "llm") return { signal: cached, from: "cache" };
  if (!deps.config.app.llmEnabled) return { signal: null, reason: LLM_DISABLED_REASON };
  if (!deps.provider) return { signal: null, reason: NO_PROVIDER_REASON };
  const result = await classifyWithLlm(classify, baseline, deps.provider, ctx);
  if (result.source === "llm") return { signal: result, from: "live" };
  return { signal: null, reason: result.fallbackReason ?? "LLM labels unavailable" };
}

/**
 * Runs the built-in classifier and finds (or makes) an LLM label for the same
 * text, so the two can be shown side by side. Never writes the cache: a
 * comparison is a look, not a label the auction should read.
 */
export async function compareClassifiers(
  input: AnalyzeInput,
  deps: AnalyzeDeps = defaultDeps(),
  clientIp = "unknown",
): Promise<CompareResponse> {
  const { classify, sampleId } = await resolveInput(input, deps, clientIp);
  const ctx: ClassifyContext = { config: deps.config, now: deps.now, provider: deps.provider };
  const heuristic = classifyHeuristic(classify, ctx);
  const llm = await llmSide(classify, heuristic, sampleId, deps, ctx);
  if (llm.signal === null) {
    return { heuristic, llm: null, llmFrom: null, llmUnavailableReason: llm.reason, fields: [], agreement: null };
  }
  const { fields, agreement } = compareSignals(heuristic, llm.signal);
  return { heuristic, llm: llm.signal, llmFrom: llm.from, llmUnavailableReason: null, fields, agreement };
}
