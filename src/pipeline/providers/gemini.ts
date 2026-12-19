import { z } from "zod";
import { parseModelJson, postJson } from "./http";
import { LlmError, type LlmProvider } from "./types";

// Google's Interactions API. New API keys get 404 from the older
// models/{id}:generateContent endpoint, so it is not used (D-014).
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";

const ResponseSchema = z
  .object({
    status: z.string().optional(),
    steps: z
      .array(
        z
          .object({
            type: z.string(),
            content: z.array(z.object({ type: z.string(), text: z.string().optional() }).loose()).optional(),
          })
          .loose(),
      )
      .optional(),
    errors: z.array(z.object({ message: z.string().optional() }).loose()).optional(),
  })
  .loose();

/** Gemini over the Interactions API, with JSON output constrained by a schema. */
export function geminiProvider(apiKey: string, model: string): LlmProvider {
  const id = model.replace(/^models\//, "");
  return {
    name: "gemini",
    model: id,
    async generateJson(prompt, schema, options) {
      const raw = await postJson(
        ENDPOINT,
        // The key goes in a header, never the URL, so it cannot leak into logs.
        { "x-goog-api-key": apiKey, "Api-Revision": API_REVISION },
        {
          model: id,
          input: prompt,
          // Public article text only, but nothing needs keeping on Google's side.
          store: false,
          response_format: { type: "text", mime_type: "application/json", schema: options.jsonSchema },
          generation_config: { max_output_tokens: options.maxOutputTokens },
        },
        options.timeoutMs,
      );
      const res = ResponseSchema.safeParse(raw);
      if (!res.success) throw new LlmError("bad_shape", "unexpected Gemini response");
      const { status, steps, errors } = res.data;
      if (status === "incomplete") throw new LlmError("truncated", "the answer was cut off");
      if (status !== "completed") {
        const detail = errors?.[0]?.message ? `: ${errors[0].message.slice(0, 120)}` : "";
        throw new LlmError("refused", `Gemini returned status ${status ?? "unknown"}${detail}`);
      }
      // Thought steps can come first; the answer is in the model_output steps.
      const text = (steps ?? [])
        .filter((s) => s.type === "model_output")
        .flatMap((s) => s.content ?? [])
        .filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("");
      if (!text) throw new LlmError("bad_shape", "no text in the Gemini response");
      return parseModelJson(text, schema);
    },
  };
}
