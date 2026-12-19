import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/experiment/route";
import { ExperimentResultSchema, apiEnvelope } from "@/core/contracts";
import { config } from "@/lib/config";

const Envelope = apiEnvelope(ExperimentResultSchema);

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/experiment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/experiment", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network in the experiment")));
  });

  it("runs the demo size and labels the result simulated", async () => {
    const { status, json } = await call({ impressions: 20000, seed: 42 });
    expect(status).toBe(200);
    if (!json.ok) throw new Error("expected ok");
    expect(json.data.simulated).toBe(true);
    expect(json.data.impressions).toBe(20000);
    expect(json.data.arms.treatment.impressions + json.data.arms.control.impressions).toBe(20000);
    expect(json.data.lift.ctr).toBeGreaterThan(0);
  });

  it("returns identical numbers for the same seed, different ones for another seed", async () => {
    const a = await call({ impressions: 5000, seed: 7 });
    const b = await call({ impressions: 5000, seed: 7 });
    const c = await call({ impressions: 5000, seed: 8 });
    expect(b.json).toEqual(a.json);
    expect(c.json).not.toEqual(a.json);
  });

  it("runs the largest allowed size quickly", async () => {
    const started = performance.now();
    const { json } = await call({ impressions: config.experiment.maxImpressions, seed: 1 });
    expect(json.ok).toBe(true);
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it.each([
    ["invalid JSON", "{nope", "BAD_INPUT"],
    ["no seed", { impressions: 20000 }, "BAD_INPUT"],
    ["a negative seed", { impressions: 20000, seed: -1 }, "BAD_INPUT"],
    ["a fractional N", { impressions: 20000.5, seed: 1 }, "BAD_INPUT"],
    ["N above the cap", { impressions: config.experiment.maxImpressions + 1, seed: 1 }, "BAD_INPUT"],
    ["N below the minimum", { impressions: config.experiment.minImpressions - 1, seed: 1 }, "BAD_INPUT"],
    ["an unknown key", { impressions: 20000, seed: 1, extra: true }, "BAD_INPUT"],
  ])("rejects %s", async (_label, body, code) => {
    const res = await call(body);
    expect(res.status).toBe(400);
    expect(res.json.ok === false && res.json.error.code).toBe(code);
  });
});
