import type { AnalyzeResponse, ErrorCode } from "@/core/contracts";
import { fnv1a, normalizeText } from "@/core/text";
import { domainOf, InvalidUrlError, normalizeUrl } from "@/core/url";
import { config as appConfig, type Config } from "@/lib/config";
import { getEnv } from "@/lib/env";
import type { CacheStore } from "./cache";
import { classifyPage } from "./classify";
import type { ClassifyInput } from "./classify/types";
import { extractArticle } from "./extract";
import { FetchError, fetchPage, type FetchedPage } from "./fetchPage";
import { providerFromEnv, type LlmProvider } from "./providers";
import { FixedWindowLimiter } from "./rateLimit";
import { sampleToInput } from "./sampleInput";
import { buildSignalStore } from "./signalStore";
import { bundledSamples, type SampleSource } from "./samples";

export type AnalyzeInput = { sampleId: string } | { url: string } | { text: string; title?: string };

export class AnalyzeError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AnalyzeError";
  }
}

export type AnalyzeDeps = {
  config: Pick<Config, "app" | "taxonomy">;
  cache: CacheStore;
  samples: SampleSource;
  now: () => number;
  /** Null when the LLM tier is off or not configured. */
  provider: LlmProvider | null;
  /** Counts live analyses (URL fetches and pasted text) per client; fixtures and cache hits are free. */
  limiter: FixedWindowLimiter;
  fetchHtml: (url: string) => Promise<FetchedPage>;
};

const PASTED_DOMAIN = "(pasted text)";
const PASTED_TITLE = "Pasted text";

// One store per server instance; it lives as long as the warm function does.
let sharedCache: CacheStore | undefined;
let sharedLimiter: FixedWindowLimiter | undefined;

/** The instance-wide signal cache; the auction route reads the same store (D-004, D-020). */
export function sharedSignalCache(): CacheStore {
  sharedCache ??= buildSignalStore(getEnv(), appConfig.app);
  return sharedCache;
}

export function defaultDeps(): AnalyzeDeps {
  const { app } = appConfig;
  sharedLimiter ??= new FixedWindowLimiter(app.rateLimit.maxLiveAnalyses, app.rateLimit.windowSeconds);
  return {
    config: appConfig,
    cache: sharedSignalCache(),
    samples: bundledSamples,
    now: Date.now,
    // Env is read per request so a key added in the host's settings applies after redeploy without code changes.
    provider: providerFromEnv(getEnv(), app.llmEnabled),
    limiter: sharedLimiter,
    fetchHtml: (url) => fetchPage(url, app.fetch),
  };
}

/** Pasted text has no URL, so its identity is a hash of the content (D-010). */
export function pastedTextInput(text: string, title: string | undefined): ClassifyInput {
  const cleanTitle = title?.trim() || PASTED_TITLE;
  const id = `text:${fnv1a(normalizeText(`${cleanTitle}\n${text}`))}`;
  return { url: id, normalizedUrl: id, domain: PASTED_DOMAIN, title: cleanTitle, text };
}

export type Plan =
  | { kind: "sample"; classify: ClassifyInput; sampleId: string }
  | { kind: "text"; classify: ClassifyInput }
  | { kind: "url"; url: string; normalizedUrl: string; sampleId?: string };

/** Validates the input and says what kind of work it needs; throws AnalyzeError on bad input. */
export function planFor(input: AnalyzeInput, deps: AnalyzeDeps): Plan {
  if ("sampleId" in input) {
    const sample = deps.samples.getSample(input.sampleId);
    if (!sample) throw new AnalyzeError("NOT_FOUND", `No sample page with id "${input.sampleId}"`);
    return { kind: "sample", classify: sampleToInput(sample), sampleId: sample.id };
  }
  if ("url" in input) {
    if (!deps.config.app.allowLiveFetch) {
      throw new AnalyzeError("BAD_INPUT", "Live URL analysis is turned off. Pick a sample page or paste text.");
    }
    try {
      const normalizedUrl = normalizeUrl(input.url);
      return { kind: "url", url: input.url.trim(), normalizedUrl, sampleId: deps.samples.sampleForUrl(normalizedUrl)?.id };
    } catch (err) {
      if (err instanceof InvalidUrlError) throw new AnalyzeError("BAD_INPUT", "Enter a full web address starting with http:// or https://");
      throw err;
    }
  }
  const text = input.text.trim();
  if (text === "") throw new AnalyzeError("BAD_INPUT", "Paste some text to analyze");
  const max = deps.config.app.maxTextChars;
  if (text.length > max) throw new AnalyzeError("BAD_INPUT", `Text is too long: ${text.length} characters, limit ${max}`);
  return { kind: "text", classify: pastedTextInput(text, input.title) };
}

export async function fetchInput(plan: Extract<Plan, { kind: "url" }>, deps: AnalyzeDeps): Promise<ClassifyInput> {
  try {
    const page = await deps.fetchHtml(plan.url);
    const max = deps.config.app.maxTextChars;
    const article = extractArticle(page.html, page.url, deps.config.app.fetch.minExtractedWords);
    return {
      url: plan.url,
      normalizedUrl: plan.normalizedUrl,
      domain: domainOf(plan.url),
      title: article.title,
      // Bounds classifier work on very long pages; the LLM sees even less (llm.maxInputChars).
      text: article.text.slice(0, max),
      language: article.language,
    };
  } catch (err) {
    if (err instanceof FetchError) throw new AnalyzeError(err.code, err.message);
    throw err;
  }
}

/** Counts one live analysis (URL fetch or pasted text) against the client's limit. */
export function chargeLiveAnalysis(deps: Pick<AnalyzeDeps, "limiter" | "config">, clientIp: string): void {
  const decision = deps.limiter.hit(clientIp);
  if (!decision.allowed) {
    const { maxLiveAnalyses, windowSeconds } = deps.config.app.rateLimit;
    throw new AnalyzeError(
      "RATE_LIMITED",
      `Limit of ${maxLiveAnalyses} live analyses per ${windowSeconds / 60} minutes reached. Try again in ${decision.retryAfterSeconds} s, or pick a sample page.`,
    );
  }
}

/**
 * Offline-world orchestrator: cache -> fixture -> rate limit -> (fetch ->
 * extract) -> classify -> cache. Only work that costs something (a live fetch
 * or a classification of new text) counts against the rate limit.
 */
export async function analyzePage(
  input: AnalyzeInput,
  deps: AnalyzeDeps = defaultDeps(),
  clientIp = "unknown",
): Promise<AnalyzeResponse> {
  const started = deps.now();
  const plan = planFor(input, deps);
  const key = plan.kind === "url" ? plan.normalizedUrl : plan.classify.normalizedUrl;
  const done = (signal: AnalyzeResponse["signal"], cache: AnalyzeResponse["cache"]): AnalyzeResponse => ({
    signal,
    cache,
    latencyMs: Math.max(0, deps.now() - started),
  });

  const cached = await deps.cache.get(key);
  if (cached) return done(cached, "hit");

  const sampleId = plan.kind === "text" ? undefined : plan.sampleId;
  const fixture = sampleId ? deps.samples.fixtureFor(sampleId) : null;
  if (fixture) {
    await deps.cache.set(key, fixture, fixture.ttlSeconds);
    return done(fixture, "hit");
  }

  let classify: ClassifyInput;
  if (plan.kind === "sample") {
    classify = plan.classify;
  } else {
    chargeLiveAnalysis(deps, clientIp);
    classify = plan.kind === "url" ? await fetchInput(plan, deps) : plan.classify;
  }

  const signal = await classifyPage(classify, { config: deps.config, now: deps.now, provider: deps.provider });
  await deps.cache.set(key, signal, signal.ttlSeconds);
  return done(signal, "miss");
}
