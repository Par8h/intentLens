import { ContextSignalSchema, type ContextSignal } from "@/core/contracts";

/**
 * Stored form of a pre-computed signal (D-010): `source` is "fixture" because
 * that is the tier serving it; `model` records what produced it ("heuristic" or
 * an LLM model id). A fallback reason belongs to the original run, not the fixture.
 */
export function toFixture(signal: ContextSignal): ContextSignal {
  const { fallbackReason: _ignored, ...rest } = signal;
  void _ignored;
  return ContextSignalSchema.parse({
    ...rest,
    source: "fixture",
    model: signal.source === "fixture" ? signal.model : (signal.model ?? signal.source),
  });
}

/**
 * Tier 0 lookup. An invalid or outdated fixture (for example an old
 * schemaVersion) returns null so the caller recomputes instead of crashing.
 */
export function parseFixture(raw: unknown): ContextSignal | null {
  if (raw === undefined || raw === null) return null;
  const parsed = ContextSignalSchema.safeParse(raw);
  return parsed.success && parsed.data.source === "fixture" ? parsed.data : null;
}

/** Fields that change on every run and say nothing about the labels. */
export function withoutRunFields(signal: ContextSignal): Omit<ContextSignal, "processedAt" | "latencyMs"> {
  const { processedAt: _p, latencyMs: _l, ...rest } = signal;
  void _p;
  void _l;
  return rest;
}
