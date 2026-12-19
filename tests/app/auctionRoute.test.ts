import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auction/route";
import { AuctionResponseSchema, apiEnvelope } from "@/core/contracts";
import { fixtureFor } from "@/pipeline/samples";

const Envelope = apiEnvelope(AuctionResponseSchema);

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/auction", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/auction", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "off");
    // The auction path must never touch the network (D-004).
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network on the auction path")));
  });

  it("runs the Goa sample in contextual mode with the winner's creative", async () => {
    const { status, json } = await call({ sampleId: "goa-beach-stays", mode: "contextual" });
    expect(status).toBe(200);
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.signalFrom).toBe("fixture");
    expect(json.data.result.winner?.campaignId).toBe("coastline-stays");
    expect(json.data.winnerAd?.advertiser).toBe("Coastline Stays");
    expect(json.data.bidRequest.site.content).toBeDefined();
  });

  it("control mode sends no page context", async () => {
    const { json } = await call({ sampleId: "goa-beach-stays", mode: "control", geo: "IND" });
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.result.winner?.campaignId).toBe("fizzup-soda");
    expect(json.data.bidRequest.site.content).toBeUndefined();
    expect(json.data.bidRequest.imp[0].pmp).toBeUndefined();
  });

  it("serves a sample's URL from its fixture", async () => {
    const { json } = await call({ url: "https://example-travelnotes.com/goa/beach-stays-december-compared?utm_source=x", mode: "contextual" });
    expect(json.ok && json.data.signalFrom).toBe("fixture");
  });

  it("gives an unseen URL the domain fallback signal without fetching", async () => {
    const { json } = await call({ url: "https://unseen-news.example/story", mode: "contextual" });
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.signalFrom).toBe("domain_fallback");
    expect(json.data.signal.source).toBe("domain_fallback");
    expect(json.data.result.signalSource).toBe("domain_fallback");
  });

  it("accepts a client-held signal", async () => {
    const signal = fixtureFor("goa-beach-stays");
    const { json } = await call({ signal, mode: "contextual" });
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.signalFrom).toBe("client");
    expect(json.data.result.winner?.campaignId).toBe("coastline-stays");
  });

  it.each([
    ["invalid JSON", "{nope", 400, "BAD_INPUT"],
    ["no mode", { sampleId: "goa-beach-stays" }, 400, "BAD_INPUT"],
    ["a bad geo", { sampleId: "goa-beach-stays", mode: "control", geo: "india" }, 400, "BAD_INPUT"],
    ["two identifiers", { sampleId: "goa-beach-stays", url: "https://a.example", mode: "control" }, 400, "BAD_INPUT"],
    ["a malformed signal", { signal: { title: "x" }, mode: "contextual" }, 400, "BAD_INPUT"],
    ["a file URL", { url: "file:///etc/passwd", mode: "contextual" }, 400, "BAD_INPUT"],
    ["unknown sample", { sampleId: "nope", mode: "contextual" }, 404, "NOT_FOUND"],
  ])("rejects %s", async (_label, body, status, code) => {
    const res = await call(body);
    expect(res.status).toBe(status);
    expect(res.json.ok === false && res.json.error.code).toBe(code);
  });
});
