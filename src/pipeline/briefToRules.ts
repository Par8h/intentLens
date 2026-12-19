import { parseBrief } from "@/core/briefRules";
import { canonicalRules } from "@/core/deals";
import type { BriefResponse } from "@/core/featureContracts";
import { config as appConfig, type Config } from "@/lib/config";
import { getEnv } from "@/lib/env";
import { LLM_DISABLED_REASON, NO_PROVIDER_REASON } from "./classify";
import { providerJsonSchema } from "./classify/llmSchema";
import { briefOutputSchema, buildBriefPrompt } from "./briefPrompt";
import { PipelineInputError } from "./inputError";
import { providerFromEnv, type LlmProvider } from "./providers";
import { LlmError } from "./providers/types";
import { FixedWindowLimiter } from "./rateLimit";

export type BriefDeps = {
  config: Pick<Config, "app" | "taxonomy" | "deals">;
  /** Null when the LLM tier is off or not configured. */
  provider: LlmProvider | null;
  /** Counts AI calls only; the built-in parser is free. */
  limiter: FixedWindowLimiter;
};

let sharedLimiter: FixedWindowLimiter | undefined;

export function defaultBriefDeps(): BriefDeps {
  const { app } = appConfig;
  sharedLimiter ??= new FixedWindowLimiter(app.rateLimit.maxLiveAnalyses, app.rateLimit.windowSeconds);
  return { config: appConfig, provider: providerFromEnv(getEnv(), app.llmEnabled), limiter: sharedLimiter };
}

/**
 * Plain-language brief -> deal rules (D-021). The AI tier reads the brief when
 * configured; any failure, a missing key or the rate limit falls back to the
 * built-in parser with the reason, the same contract as page labelling (D-005).
 */
export async function briefToRules(brief: string, clientKey: string, deps: BriefDeps = defaultBriefDeps()): Promise<BriefResponse> {
  const { app, taxonomy, deals } = deps.config;
  const text = brief.trim();
  if (text === "") throw new PipelineInputError("BAD_INPUT", "Describe the readers you want, for example \"Indian readers comparing Goa hotels\".");
  if (text.length > deals.brief.maxChars) {
    throw new PipelineInputError("BAD_INPUT", `Keep the description under ${deals.brief.maxChars} characters.`);
  }

  const builtIn = (fallbackReason: string): BriefResponse => ({ ...parseBrief(text, taxonomy, deals), source: "heuristic", fallbackReason });
  if (!app.llmEnabled) return builtIn(LLM_DISABLED_REASON);
  const provider = deps.provider;
  if (!provider) return builtIn(NO_PROVIDER_REASON);
  const limit = deps.limiter.hit(clientKey);
  if (!limit.allowed) return builtIn(`AI limit reached, try again in ${limit.retryAfterSeconds} s; used the built-in parser`);

  try {
    const schema = briefOutputSchema(taxonomy, deals);
    const out = await provider.generateJson(buildBriefPrompt(text, taxonomy, deals), schema, {
      timeoutMs: app.llm.timeoutMs,
      maxOutputTokens: app.llm.maxOutputTokens,
      effort: app.llm.effort,
      jsonSchema: providerJsonSchema(schema),
    });
    // A tier1 already covers its sub-categories, so listing both would only clutter the rules.
    const tier1s = new Set(out.categories.filter((c) => !c.includes(".")));
    const categories = out.categories.filter((c) => !c.includes(".") || !tier1s.has(c.split(".")[0]));
    const rules = canonicalRules({ ...out, categories: categories.slice(0, deals.brief.maxCategories) });
    const notes = out.notes.map((n) => n.trim()).filter(Boolean);
    return {
      rules,
      notes,
      // Same test as the built-in parser: a stated risk preference counts too.
      recognised:
        rules.categories.length + rules.intentStages.length + rules.geo.length > 0 ||
        rules.maxSuitability !== deals.brief.defaultMaxSuitability,
      source: "llm",
      model: provider.model,
    };
  } catch (err) {
    const why = err instanceof LlmError ? err.message : "unexpected error";
    return builtIn(`${provider.name} unavailable (${why}); used the built-in parser`);
  }
}
