import { z } from "zod";
import type { TaxonomyConfig } from "@/core/configSchemas";
import { EntitySchema, IntentStageSchema, SentimentSchema, SuitabilityTierSchema } from "@/core/contracts";
import type { JsonSchema } from "../providers/types";

/**
 * What the model is asked for: only the fields it is good at. Identity,
 * quality, sensitivity and TTL come from the input, the heuristic and config.
 * Numbers are clamped after parsing instead of bounded in the schema, because
 * structured-output modes reject some JSON Schema keywords.
 */
export function llmOutputSchema(taxonomy: TaxonomyConfig) {
  const ids = taxonomy.categories.map((c) => c.id) as [string, ...string[]];
  return z.object({
    summary: z.string(),
    categories: z.array(z.object({ id: z.enum(ids), confidence: z.number() })),
    keywords: z.array(z.string()),
    entities: z.array(z.object({ name: z.string(), type: EntitySchema.shape.type })),
    sentiment: SentimentSchema,
    sentimentScore: z.number(),
    intent: z.object({ stage: IntentStageSchema, confidence: z.number(), rationale: z.string() }),
    suitability: z.object({ tier: SuitabilityTierSchema, flags: z.array(z.string()), rationale: z.string() }),
  });
}
export type LlmOutput = z.infer<ReturnType<typeof llmOutputSchema>>;

const UNSUPPORTED = new Set(["$schema", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength", "minItems", "maxItems", "pattern", "format"]);

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node === null || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSUPPORTED.has(key))
      .map(([key, value]) => [key, strip(value)]),
  );
}

/** The plain JSON Schema both providers accept (objects closed, every field required). */
export function providerJsonSchema(schema: z.ZodType): JsonSchema {
  return strip(z.toJSONSchema(schema)) as JsonSchema;
}
