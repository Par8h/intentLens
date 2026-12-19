import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/brief/route";
import { apiEnvelope } from "@/core/contracts";
import { BriefResponseSchema } from "@/core/featureContracts";

const Envelope = apiEnvelope(BriefResponseSchema);

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/brief", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/brief", () => {
  beforeEach(() => {
    // No keys in tests, so the built-in parser answers and nothing reaches the network.
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network")));
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });

  it("returns rules from the built-in parser with no key", async () => {
    const { status, json } = await call({ brief: "UK readers shortlisting electric SUVs, news is fine" });
    expect(status).toBe(200);
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.source).toBe("heuristic");
    expect(json.data.rules).toMatchObject({ geo: ["GBR"], maxSuitability: "medium_risk", intentStages: ["comparison"] });
    expect(json.data.rules.categories).toEqual(expect.arrayContaining(["autos.buying", "autos.ev"]));
  });

  it.each([
    ["invalid JSON", "{nope"],
    ["no brief", {}],
    ["an extra field", { brief: "hotels", rules: {} }],
    ["an empty brief", { brief: " " }],
    ["an over-long brief", { brief: "x".repeat(501) }],
  ])("rejects %s", async (_label, body) => {
    const { status, json } = await call(body);
    expect(status).toBe(400);
    expect(json.ok || json.error.code).toBe("BAD_INPUT");
  });
});
