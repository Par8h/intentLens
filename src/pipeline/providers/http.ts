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
  if (!res.ok) throw new LlmError("http", `provider returned HTTP ${res.status}${await errorDetail(res)}`);
  try {
    return await res.json();
  } catch {
    throw new LlmError("bad_json", "provider response was not JSON");
  }
}

/**
 * The provider's own error message, shortened, so a retired model or a bad
 * request explains itself in fallbackReason. Both providers put it in
 * `error.message`; neither echoes the API key there.
 */
async function errorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: unknown } };
    const message = body?.error?.message;
    return typeof message === "string" && message.trim() ? `: ${message.trim().slice(0, 160)}` : "";
  } catch {
    return "";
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
