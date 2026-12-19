import type { z } from "zod";
import { LlmError } from "./types";

/** POST JSON with a hard deadline, mapping transport failures to LlmError. */
export async function postJson(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const name = (err as Error | undefined)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new LlmError("timeout", `timed out after ${timeoutMs / 1000} s`);
    throw new LlmError("http", "could not reach the provider");
  }
  if (res.status === 429) throw new LlmError("quota", "quota or rate limit reached (HTTP 429)");
  if (!res.ok) throw new LlmError("http", `provider returned HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new LlmError("bad_json", "provider response was not JSON");
  }
}

/** Parse the model's text as JSON and validate it against the expected schema. */
export function parseModelJson<T>(text: string, schema: z.ZodType<T>): T {
  let raw: unknown;
  try {
    // Some models wrap JSON in a code fence even when asked not to.
    raw = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new LlmError("bad_json", "model output was not valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new LlmError("bad_shape", "model output did not match the expected fields");
  return parsed.data;
}
