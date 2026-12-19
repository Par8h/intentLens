import { BriefRequestSchema, BriefResponseSchema } from "@/core/featureContracts";
import { fail, ok } from "@/lib/http";
import { briefToRules } from "@/pipeline/briefToRules";
import { PipelineInputError } from "@/pipeline/inputError";
import { clientIpFrom } from "@/pipeline/rateLimit";

// No `runtime` export (D-008). Covers one LLM call at app.json llm.timeoutMs.
export const maxDuration = 15;

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", 'Send a JSON body such as {"brief": "Indian readers comparing Goa hotels, ready to book"}');
  }
  const parsed = BriefRequestSchema.safeParse(body);
  if (!parsed.success) return fail("BAD_INPUT", "Send a brief: a short plain-language description of the readers you want");
  try {
    return ok(BriefResponseSchema, await briefToRules(parsed.data.brief, clientIpFrom(request.headers)));
  } catch (err) {
    if (err instanceof PipelineInputError) return fail(err.code, err.message);
    console.error("brief failed", err);
    return fail("INTERNAL", "Could not read the description. Try again, or set the rules by hand.");
  }
}
