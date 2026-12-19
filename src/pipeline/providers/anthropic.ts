import { z } from "zod";
import { parseModelJson, postJson } from "./http";
import { LlmError, type LlmProvider } from "./types";

const ENDPOINT = "https://api.anthropic.com/v1/messages";
// 2026-10-21 rejects temperature/top_p/top_k, so none are sent.
const API_VERSION = "2026-10-21";

const ResponseSchema = z.object({
  stop_reason: z.string().nullable().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() }).loose()),
});

/** Anthropic Messages API over REST with structured outputs (output_config.format). */
export function anthropicProvider(apiKey: string, model: string): LlmProvider {
  return {
    name: "anthropic",
    model,
    async generateJson(prompt, schema, options) {
      const raw = await postJson(
        ENDPOINT,
        { "x-api-key": apiKey, "anthropic-version": API_VERSION },
        {
          model,
          max_tokens: options.maxOutputTokens,
          messages: [{ role: "user", content: prompt }],
          // Thinking tokens count against max_tokens; low effort suits a one-shot classification.
          output_config: {
            format: { type: "json_schema", schema: options.jsonSchema },
            ...(options.effort ? { effort: options.effort } : {}),
          },
        },
        options.timeoutMs,
      );
      const res = ResponseSchema.safeParse(raw);
      if (!res.success) throw new LlmError("bad_shape", "unexpected Anthropic response");
      if (res.data.stop_reason === "refusal") throw new LlmError("refused", "the model declined the request");
      if (res.data.stop_reason === "max_tokens") throw new LlmError("truncated", "the answer was cut off");
      // Thinking blocks can come first, so look for the text block rather than content[0].
      const text = res.data.content.find((b) => b.type === "text")?.text;
      if (!text) throw new LlmError("bad_shape", "no text in the Anthropic response");
      return parseModelJson(text, schema);
    },
  };
}
