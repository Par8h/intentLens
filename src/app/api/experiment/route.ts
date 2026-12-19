import { ExperimentRequestSchema, ExperimentResultSchema } from "@/core/contracts";
import { fail, ok } from "@/lib/http";
import { runSimulatedExperiment } from "@/pipeline/experimentRun";
import { PipelineInputError } from "@/pipeline/inputError";

// POST so the result is never prerendered (D-008). The simulation is seeded:
// the same body always returns the same numbers.

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", 'Send a JSON body such as {"impressions": 20000, "seed": 42}');
  }
  const parsed = ExperimentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("BAD_INPUT", "Send impressions (a whole number), seed (a whole number from 0 to 4294967295) and an optional ISO-3 geo");
  }
  try {
    return ok(ExperimentResultSchema, runSimulatedExperiment(parsed.data));
  } catch (err) {
    if (err instanceof PipelineInputError) return fail(err.code, err.message);
    console.error("experiment failed", err);
    return fail("INTERNAL", "The simulation failed. Try again.");
  }
}
