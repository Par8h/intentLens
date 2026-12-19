import { CompareRequestSchema, CompareResponseSchema } from "@/core/featureContracts";
import { fail, ok } from "@/lib/http";
import { AnalyzeError } from "@/pipeline/analyzePage";
import { compareClassifiers } from "@/pipeline/compareClassifiers";
import { clientIpFrom } from "@/pipeline/rateLimit";

// No `runtime` export (D-008). Same worst case as /api/analyze: a 6 s fetch
// plus an 8 s LLM call.
export const maxDuration = 20;

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", 'Send a JSON body such as {"sampleId": "goa-beach-stays"}');
  }
  const parsed = CompareRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("BAD_INPUT", "Send exactly one of: sampleId, url, or text (with an optional title)");
  }
  try {
    return ok(CompareResponseSchema, await compareClassifiers(parsed.data, undefined, clientIpFrom(request.headers)));
  } catch (err) {
    if (err instanceof AnalyzeError) return fail(err.code, err.message);
    console.error("compare failed", err);
    return fail("INTERNAL", "Comparison failed. Try again or pick a sample page.");
  }
}
