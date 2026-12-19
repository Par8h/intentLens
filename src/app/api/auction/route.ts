import { AuctionRequestSchema, AuctionResponseSchema } from "@/core/contracts";
import { fail, ok } from "@/lib/http";
import { AuctionInputError, runPageAuction } from "@/pipeline/pageAuction";

// No `runtime` export (D-008). The auction path reads only pre-computed
// signals, so it never fetches or calls a model (D-004).

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("BAD_INPUT", "Send a JSON body such as {\"sampleId\": \"goa-beach-stays\", \"mode\": \"contextual\"}");
  }
  const parsed = AuctionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "BAD_INPUT",
      "Send mode (contextual or control), an optional ISO-3 geo, and exactly one of: sampleId, url, or signal",
    );
  }
  try {
    return ok(AuctionResponseSchema, await runPageAuction(parsed.data));
  } catch (err) {
    if (err instanceof AuctionInputError) return fail(err.code, err.message);
    console.error("auction failed", err);
    return fail("INTERNAL", "Auction failed. Try again or pick a sample page.");
  }
}
