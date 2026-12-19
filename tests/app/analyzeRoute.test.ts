import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { AnalyzeResponseSchema, apiEnvelope } from "@/core/contracts";

const Envelope = apiEnvelope(AnalyzeResponseSchema);

async function call(body: unknown): Promise<{ status: number; json: ReturnType<typeof Envelope.parse> }> {
  const res = await POST(
    new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/analyze", () => {
  it("analyzes a sample page", async () => {
    const { status, json } = await call({ sampleId: "airline-emergency-landing" });
    expect(status).toBe(200);
    expect(json.ok && json.data.signal.suitability.tier).toBe("medium_risk");
  });

  it("analyzes pasted text", async () => {
    const { json } = await call({ text: "Five cosy monsoon recipe ideas: fry pakora, simmer chai.", title: "Rainy day" });
    expect(json.ok && json.data.signal.source).toBe("heuristic");
    expect(json.ok && json.data.signal.title).toBe("Rainy day");
  });

  it.each([
    ["invalid JSON", "{not json", 400, "BAD_INPUT"],
    ["no field", {}, 400, "BAD_INPUT"],
    ["two fields", { sampleId: "goa-beach-stays", text: "x" }, 400, "BAD_INPUT"],
    ["a URL (Phase 3)", { url: "https://example.com/a" }, 400, "BAD_INPUT"],
    ["unknown sample", { sampleId: "nope" }, 404, "NOT_FOUND"],
    ["empty text", { text: "  " }, 400, "BAD_INPUT"],
  ])("rejects %s", async (_label, body, status, code) => {
    const res = await call(body);
    expect(res.status).toBe(status);
    expect(res.json.ok === false && res.json.error.code).toBe(code);
  });
});
