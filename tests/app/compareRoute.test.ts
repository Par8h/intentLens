import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/compare/route";
import { apiEnvelope } from "@/core/contracts";
import { CompareResponseSchema } from "@/core/featureContracts";

const Envelope = apiEnvelope(CompareResponseSchema);

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/compare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/compare", () => {
  // No key: the sample side comes from the committed fixture, never a model call.
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "off");
  });

  it("compares a sample with no key", async () => {
    const { status, json } = await call({ sampleId: "airline-emergency-landing" });
    expect(status).toBe(200);
    if (!json.ok) throw new Error(json.error.message);
    expect(json.data.llmFrom).toBe("fixture");
    expect(json.data.agreement?.total).toBe(6);
  });

  it("explains the missing LLM side for pasted text", async () => {
    const { json } = await call({ text: "Weekend markets in Pune sell fresh produce, spices and street food at fair prices. ".repeat(3) });
    expect(json.ok && json.data.llmUnavailableReason).toBe("no LLM provider configured");
  });

  it.each([
    ["invalid JSON", "{nope", 400, "BAD_INPUT"],
    ["two inputs", { sampleId: "a", text: "b" }, 400, "BAD_INPUT"],
    ["an unknown sample", { sampleId: "nope" }, 404, "NOT_FOUND"],
  ])("rejects %s", async (_label, body, status, code) => {
    const res = await call(body);
    expect(res.status).toBe(status);
    expect(res.json.ok === false && res.json.error.code).toBe(code);
  });
});
