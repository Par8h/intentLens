import { z } from "zod";
import { parseModelJson, postJson } from "./http";
import { LlmError, type LlmProvider } from "./types";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const ResponseSchema = z.object({
  candidates: z
    .array(
      z
        .object({
          finishReason: z.string().optional(),
          content: z.object({ parts: z.array(z.object({ text: z.string().optional() }).loose()).optional() }).loose().optional(),
        })
        .loose(),
    )
    .optional(),
});

/** Gemini generateContent over REST, asking for a JSON response. */
export function geminiProvider(apiKey: string, model: string): LlmProvider {
  const id = model.replace(/^models\//, "");
  return {
    name: "gemini",
    model: id,
    async generateJson(prompt, schema, options) {
      const raw = await postJson(
        `${BASE}/${encodeURIComponent(id)}:generateContent`,
        // The key goes in a header, never the URL, so it cannot leak into logs.
        { "x-goog-api-key": apiKey },
        {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: options.jsonSchema,
            maxOutputTokens: options.maxOutputTokens,
          },
        },
        options.timeoutMs,
      );
      const res = ResponseSchema.safeParse(raw);
      const candidate = res.success ? res.data.candidates?.[0] : undefined;
      if (!candidate) throw new LlmError("refused", "Gemini returned no answer");
      if (candidate.finishReason === "MAX_TOKENS") throw new LlmError("truncated", "the answer was cut off");
      if (candidate.finishReason === "SAFETY") throw new LlmError("refused", "Gemini blocked the answer");
      const text = (candidate.content?.parts ?? []).map((p) => p.text ?? "").join("");
      if (!text) throw new LlmError("bad_shape", "no text in the Gemini response");
      return parseModelJson(text, schema);
    },
  };
}
