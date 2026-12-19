import type { z } from "zod";
import { apiEnvelope, type ErrorCode } from "@/core/contracts";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };

/** Short, friendly heading per error code; the server's message carries the detail. */
export const errorTitle: Record<ErrorCode, string> = {
  BAD_INPUT: "Check the input",
  FETCH_FAILED: "Could not read that page",
  RATE_LIMITED: "Live analysis limit reached",
  NOT_FOUND: "Not found",
  INTERNAL: "Something went wrong",
};

/** POSTs JSON and validates the reply against the same zod schema the route uses. */
export async function postJson<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const parsed = apiEnvelope(schema).safeParse(await res.json());
    if (!parsed.success) return { ok: false, error: { code: "INTERNAL", message: "The server sent an unexpected reply." } };
    return parsed.data as ApiResult<T>;
  } catch {
    return { ok: false, error: { code: "INTERNAL", message: "Network error. Check your connection and try again." } };
  }
}
