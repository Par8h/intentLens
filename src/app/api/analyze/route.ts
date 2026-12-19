import { AnalyzeRequestSchema, AnalyzeResponseSchema } from "@/core/contracts";
import { fail, ok } from "@/lib/http";
import { AnalyzeError, analyzePage } from "@/pipeline/analyzePage";

// No `runtime` export (D-008). maxDuration covers the Phase 3 worst case of a
// 6 s fetch plus an 8 s LLM call (D-010).
export const maxDuration = 20;

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", "Send a JSON body such as {\"sampleId\": \"goa-beach-stays\"}");
  }
  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("BAD_INPUT", "Send exactly one of: sampleId, url, or text (with an optional title)");
  }
  const input = parsed.data;
  if ("url" in input) {
    return fail("BAD_INPUT", "Live URL analysis is not available yet. Pick a sample page or paste text.");
  }
  try {
    return ok(AnalyzeResponseSchema, await analyzePage(input));
  } catch (err) {
    if (err instanceof AnalyzeError) return fail(err.code, err.message);
    console.error("analyze failed", err);
    return fail("INTERNAL", "Analysis failed. Try again or pick a sample page.");
  }
}
