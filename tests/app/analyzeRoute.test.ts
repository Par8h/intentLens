import { beforeEach, describe, expect, it, vi } from "vitest";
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
  // Pin the no-key state so a developer's .env.local never makes these tests call a real model.
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "off");
  });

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

  it("serves a sample page's URL from its fixture, with no network", async () => {
    const { status, json } = await call({ url: "https://example-travelnotes.com/goa/beach-stays-december-compared" });
    expect(status).toBe(200);
    expect(json.ok && json.data.cache).toBe("hit");
    expect(json.ok && json.data.signal.source).toBe("fixture");
  });

  it("says when no LLM is configured for pasted text", async () => {
    const { json } = await call({ text: "A short note about the cricket final and the winning team." });
    expect(json.ok && json.data.signal.fallbackReason).toBe("no LLM provider configured");
  });

  it.each([
    ["invalid JSON", "{not json", 400, "BAD_INPUT"],
    ["no field", {}, 400, "BAD_INPUT"],
    ["two fields", { sampleId: "goa-beach-stays", text: "x" }, 400, "BAD_INPUT"],
    ["a loopback URL", { url: "http://127.0.0.1/admin" }, 400, "BAD_INPUT"],
    ["the metadata address", { url: "http://169.254.169.254/latest/meta-data/" }, 400, "BAD_INPUT"],
    ["a file URL", { url: "file:///etc/passwd" }, 400, "BAD_INPUT"],
    ["unknown sample", { sampleId: "nope" }, 404, "NOT_FOUND"],
    ["empty text", { text: "  " }, 400, "BAD_INPUT"],
  ])("rejects %s", async (_label, body, status, code) => {
    const res = await call(body);
    expect(res.status).toBe(status);
    expect(res.json.ok === false && res.json.error.code).toBe(code);
  });
});
