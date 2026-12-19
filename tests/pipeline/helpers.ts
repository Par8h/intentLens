import { config } from "@/lib/config";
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
