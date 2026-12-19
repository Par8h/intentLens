import type { z } from "zod";

export type JsonSchema = Record<string, unknown>;

export type GenerateOptions = {
  timeoutMs: number;
  maxOutputTokens: number;
  /** Reasoning effort where the provider supports it (Anthropic); null leaves it to the model's default. */
  effort: "low" | "medium" | "high" | null;
  /** Plain JSON Schema sent to the provider; the zod schema still validates the answer. */
  jsonSchema: JsonSchema;
};

/** Why a call failed, in words safe to show in the UI (never key material). */
export type LlmFailure = "timeout" | "quota" | "http" | "refused" | "truncated" | "bad_json" | "bad_shape";

export class LlmError extends Error {
  constructor(
    readonly kind: LlmFailure,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/**
 * One interface for every model vendor, so adding one never touches the
 * classifier (CLAUDE.md rule 3). Implementations throw LlmError on any failure.
 */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  generateJson<T>(prompt: string, schema: z.ZodType<T>, options: GenerateOptions): Promise<T>;
}
