import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/deals/route";
import { DealResponseSchema, apiEnvelope } from "@/core/contracts";
import { config } from "@/lib/config";

const Envelope = apiEnvelope(DealResponseSchema);
const seed = config.deals.seedDeals[0];

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/deals", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network in the deal builder")));
  });

  it("rebuilds the seed travel deal with its id, the Goa page and simulated reach", async () => {
    const { status, json } = await call({ rules: seed.rules });
    expect(status).toBe(200);
    if (!json.ok) throw new Error("expected ok");
    const { deal, excludedPages, seedDeal } = json.data;
    expect(deal.id).toBe("IL-F9EDE820");
    expect(seedDeal).toEqual({ name: seed.name, buyers: ["Coastline Stays"] });
    expect(deal.matchingPages.map((p) => p.sampleId)).toContain("goa-beach-stays");
    expect(deal.estimatedDailyImpressions).toBeGreaterThan(0);
    expect(deal.pmpSnippet.deals[0]).toEqual({ id: "IL-F9EDE820", bidfloor: deal.floorCpm, at: 1 });
    // Every sample is accounted for: matched or excluded with a reason.
    expect(deal.matchingPages.length + excludedPages.length).toBe(8);
    expect(excludedPages.find((p) => p.sampleId === "airline-emergency-landing")?.reason).toMatch(/Suitability|Intent|category/);
  });

  it("gives the same id for the same rules in any order", async () => {
    const a = await call({ rules: { categories: ["food", "travel"], intentStages: ["comparison", "research"], maxSuitability: "medium_risk", geo: [] } });
    const b = await call({ rules: { categories: ["travel", "food"], intentStages: ["research", "comparison"], maxSuitability: "medium_risk", geo: [] } });
    if (!a.json.ok || !b.json.ok) throw new Error("expected ok");
    expect(a.json.data.deal.id).toBe(b.json.data.deal.id);
    expect(a.json.data.seedDeal).toBeNull();
  });

  it("uses the given name", async () => {
    const { json } = await call({ rules: seed.rules, name: "Goa winter" });
    expect(json.ok && json.data.deal.name).toBe("Goa winter");
  });

  it.each([
    ["invalid JSON", "{nope"],
    ["no rules", { name: "x" }],
    ["a bad suitability", { rules: { ...seed.rules, maxSuitability: "safe" } }],
    ["a bad geo", { rules: { ...seed.rules, geo: ["india"] } }],
    ["an unknown category", { rules: { ...seed.rules, categories: ["travel.space"] } }],
    ["a long name", { rules: seed.rules, name: "x".repeat(81) }],
  ])("rejects %s", async (_label, body) => {
    const res = await call(body);
    expect(res.status).toBe(400);
    expect(res.json.ok === false && res.json.error.code).toBe("BAD_INPUT");
  });
});
