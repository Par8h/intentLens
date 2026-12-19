import { ExportRequestSchema, RunExportSchema } from "@/core/featureContracts";
import { fail, ok } from "@/lib/http";
import { PipelineInputError } from "@/pipeline/inputError";
import { buildRunExport } from "@/pipeline/runExport";

// No `runtime` export (D-008). Reads the client's signal, config and fixtures
// only: no fetch, no model call (D-004).

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", 'Send a JSON body such as {"signal": {...}, "geo": "IND", "impressions": 20000, "seed": 42}');
  }
  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("BAD_INPUT", "Send a ContextSignal as signal, plus an optional ISO-3 geo, impressions and seed");
  }
  try {
    return ok(RunExportSchema, await buildRunExport(parsed.data));
  } catch (err) {
    if (err instanceof PipelineInputError) return fail(err.code, err.message);
    console.error("export failed", err);
    return fail("INTERNAL", "Could not build the export. Try again.");
  }
}
