import type { AppConfig, TaxonomyConfig } from "@/core/configSchemas";
import type { ContextSignal } from "@/core/contracts";
import type { LlmProvider } from "../providers/types";

/** What every classifier sees: extracted page text plus identity fields already normalised. */
export type ClassifyInput = {
  url: string;
  normalizedUrl: string;
  domain: string;
  title: string;
  text: string;
  language?: string;
  /** Publisher section when known (samples); drives cache TTL before the top category does. */
  section?: string;
};

export type ClassifyContext = {
  config: { app: AppConfig; taxonomy: TaxonomyConfig };
  /** Injected so processedAt and latencyMs are deterministic in tests and fixtures. */
  now: () => number;
  /** Tier 2 model; null or absent means the LLM tier is off. Injected so tests never call a real API. */
  provider?: LlmProvider | null;
};

/**
 * One interface for every tier (heuristic, LLM, embeddings later),
 * so adding a classifier never touches its callers.
 */
export interface Classifier {
  readonly name: string;
  classify(input: ClassifyInput, ctx: ClassifyContext): Promise<ContextSignal>;
}
