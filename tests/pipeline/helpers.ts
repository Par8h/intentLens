import { config } from "@/lib/config";
import type { AnalyzeDeps } from "@/pipeline/analyzePage";
import { MemoryLruStore } from "@/pipeline/cache";
import { FixedWindowLimiter } from "@/pipeline/rateLimit";
import { bundledSamples } from "@/pipeline/samples";
import type { ClassifyContext, ClassifyInput } from "@/pipeline/classify/types";

export { config };

export const FIXED_NOW = Date.parse("2026-12-19T10:00:00.000Z");

/** A clock that advances 1 ms per call, so latency is non-zero yet deterministic. */
export function stepClock(start = FIXED_NOW): () => number {
  let t = start;
  return () => t++;
}

export function ctx(now: () => number = stepClock()): ClassifyContext {
  return { config, now };
}

export function textInput(text: string, title = "Test page", extra: Partial<ClassifyInput> = {}): ClassifyInput {
  return {
    url: "https://example-site.com/page",
    normalizedUrl: "https://example-site.com/page",
    domain: "example-site.com",
    title,
    text,
    ...extra,
  };
}

/** analyzePage deps with no network, no LLM and a generous rate limit unless overridden. */
export function analyzeDeps(overrides: Partial<AnalyzeDeps> = {}): AnalyzeDeps {
  const now = overrides.now ?? stepClock();
  return {
    config,
    cache: new MemoryLruStore(50, now),
    samples: bundledSamples,
    now,
    provider: null,
    limiter: new FixedWindowLimiter(100, 600, now),
    fetchHtml: () => Promise.reject(new Error("no network in tests")),
    ...overrides,
  };
}
