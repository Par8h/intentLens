import type { z } from "zod";
import { apiEnvelope, type ErrorCode } from "@/core/contracts";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };
type ApiError = Extract<ApiResult<never>, { ok: false }>;

/** Short, friendly heading per error code; the server's message carries the detail. */
export const errorTitle: Record<ErrorCode, string> = {
  BAD_INPUT: "Check the input",
  FETCH_FAILED: "Could not read that page",
  RATE_LIMITED: "Live analysis limit reached",
  NOT_FOUND: "Not found",
  INTERNAL: "Something went wrong",
};

/**
 * A reply that is not our JSON envelope comes from the platform, not the app
 * (a function timeout, a gateway error). Explain it by status instead of
 * showing raw HTML or a parser error.
 */
export function platformError(status: number): ApiError {
  const fail = (code: ErrorCode, message: string): ApiError => ({ ok: false, error: { code, message } });
  if (status === 408 || status === 504) {
    return fail("INTERNAL", "The server took too long to answer. Try again, or pick a sample page, which answers instantly.");
  }
  if (status === 413) return fail("BAD_INPUT", "That request was too large. Paste a shorter text.");
  if (status === 429) return fail("RATE_LIMITED", "Too many requests in a short time. Wait a minute and try again.");
  if (status === 404 || status === 405) return fail("NOT_FOUND", "That part of the app is not available on this server.");
  return fail("INTERNAL", `The server had a problem (HTTP ${status}). Try again in a moment.`);
}

/** POSTs JSON and validates the reply against the same zod schema the route uses. */
export async function postJson<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: { code: "INTERNAL", message: "Network error. Check your connection and try again." } };
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return platformError(res.status);
  }
  const parsed = apiEnvelope(schema).safeParse(json);
  if (!parsed.success) {
    return res.ok
      ? { ok: false, error: { code: "INTERNAL", message: "The server sent an unexpected reply. Try reloading the page." } }
      : platformError(res.status);
  }
  return parsed.data as ApiResult<T>;
}
