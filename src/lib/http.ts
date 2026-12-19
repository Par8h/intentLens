import type { z } from "zod";
import type { ErrorCode } from "@/core/contracts";

const statusByCode: Record<ErrorCode, number> = {
  BAD_INPUT: 400,
  FETCH_FAILED: 422,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  INTERNAL: 500,
};

/** Validates the payload against its schema before sending, so routes cannot drift from the contract. */
export function ok<T>(schema: z.ZodType<T>, data: unknown, init?: ResponseInit): Response {
  return Response.json({ ok: true, data: schema.parse(data) }, init);
}

export function fail(code: ErrorCode, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status: statusByCode[code] });
}
