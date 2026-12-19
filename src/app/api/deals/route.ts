import { DealRequestSchema, DealResponseSchema } from "@/core/contracts";
import { fail, ok } from "@/lib/http";
import { buildDealFromRules } from "@/pipeline/dealBuilder";
import { PipelineInputError } from "@/pipeline/inputError";

// POST, not GET: under Cache Components a GET that reads no request data is
// prerendered (D-008). Deals read fixtures and config only; no network.

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", 'Send a JSON body such as {"rules": {"categories": ["travel"], "intentStages": [], "maxSuitability": "low_risk", "geo": []}}');
  }
  const parsed = DealRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("BAD_INPUT", "Send rules with categories, intentStages, maxSuitability and geo (ISO-3 codes), and an optional name");
  }
  try {
    return ok(DealResponseSchema, buildDealFromRules(parsed.data));
  } catch (err) {
    if (err instanceof PipelineInputError) return fail(err.code, err.message);
    console.error("deal build failed", err);
    return fail("INTERNAL", "Could not build the deal. Try again.");
  }
}
