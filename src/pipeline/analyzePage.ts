import type { AnalyzeResponse, ErrorCode } from "@/core/contracts";
import { fnv1a, normalizeText } from "@/core/text";
import { config as appConfig, type Config } from "@/lib/config";
import { MemoryLruStore, type CacheStore } from "./cache";
import { classifyPage } from "./classify";
import type { ClassifyInput } from "./classify/types";
import { sampleToInput } from "./sampleInput";
import { bundledSamples, type SampleSource } from "./samples";

export type AnalyzeInput = { sampleId: string } | { text: string; title?: string };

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
};

const PASTED_DOMAIN = "(pasted text)";
const PASTED_TITLE = "Pasted text";

// One store per server instance; it lives as long as the warm function does.
let sharedCache: CacheStore | undefined;

export function defaultDeps(): AnalyzeDeps {
  sharedCache ??= new MemoryLruStore(appConfig.app.cache.maxEntries);
  return { config: appConfig, cache: sharedCache, samples: bundledSamples, now: Date.now };
}

/** Pasted text has no URL, so its identity is a hash of the content (D-010). */
export function pastedTextInput(text: string, title: string | undefined): ClassifyInput {
  const cleanTitle = title?.trim() || PASTED_TITLE;
  const id = `text:${fnv1a(normalizeText(`${cleanTitle}\n${text}`))}`;
  return { url: id, normalizedUrl: id, domain: PASTED_DOMAIN, title: cleanTitle, text };
}

function inputFor(input: AnalyzeInput, deps: AnalyzeDeps): { classify: ClassifyInput; sampleId?: string } {
  if ("sampleId" in input) {
    const sample = deps.samples.getSample(input.sampleId);
    if (!sample) throw new AnalyzeError("NOT_FOUND", `No sample page with id "${input.sampleId}"`);
    return { classify: sampleToInput(sample), sampleId: sample.id };
  }
  const text = input.text.trim();
  if (text === "") throw new AnalyzeError("BAD_INPUT", "Paste some text to analyze");
  const max = deps.config.app.maxTextChars;
  if (text.length > max) throw new AnalyzeError("BAD_INPUT", `Text is too long: ${text.length} characters, limit ${max}`);
  return { classify: pastedTextInput(text, input.title) };
}

/**
 * Offline-world orchestrator: cache -> fixture -> classify -> cache. Live URL
 * fetching joins in Phase 3 between the fixture lookup and classification.
 */
export async function analyzePage(input: AnalyzeInput, deps: AnalyzeDeps = defaultDeps()): Promise<AnalyzeResponse> {
  const started = deps.now();
  const { classify, sampleId } = inputFor(input, deps);
  const key = classify.normalizedUrl;
  const done = (signal: AnalyzeResponse["signal"], cache: AnalyzeResponse["cache"]): AnalyzeResponse => ({
    signal,
    cache,
    latencyMs: Math.max(0, deps.now() - started),
  });

  const cached = await deps.cache.get(key);
  if (cached) return done(cached, "hit");

  const fixture = sampleId ? deps.samples.fixtureFor(sampleId) : null;
  if (fixture) {
    await deps.cache.set(key, fixture, fixture.ttlSeconds);
    return done(fixture, "hit");
  }

  const signal = await classifyPage(classify, { config: deps.config, now: deps.now });
  await deps.cache.set(key, signal, signal.ttlSeconds);
  return done(signal, "miss");
}
