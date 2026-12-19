import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/export/route";
import { apiEnvelope } from "@/core/contracts";
import { RunExportSchema } from "@/core/featureContracts";
import { config } from "@/lib/config";
import { fixtureFor } from "@/pipeline/samples";

const Envelope = apiEnvelope(RunExportSchema);
const goa = fixtureFor("goa-beach-stays")!;

async function call(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: Envelope.parse(await res.json()) };
}

describe("POST /api/export", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network in the export path")));
  });

  it("exports the Goa run: contextual beats control, defaults from experiment.json, labelled simulated", async () => {
    const { status, json } = await call({ signal: goa });
    expect(status).toBe(200);
    if (!json.ok) throw new Error(json.error.message);
    const run = json.data;
    expect(run.simulated).toBe(true);
    expect(run.inputs).toMatchObject({ geo: config.app.defaultGeo, impressions: config.experiment.defaultImpressions, seed: config.experiment.defaultSeed });
    expect(run.auction.contextual.result.mode).toBe("contextual");
    expect(run.auction.control.result.mode).toBe("control");
    expect(run.summary.contextualClearingCpm).toBe(run.auction.contextual.result.clearingPriceCpm);
    expect(run.summary.contextualClearingCpm!).toBeGreaterThan(run.summary.controlClearingCpm ?? 0);
    expect(run.experiment.seed).toBe(config.experiment.defaultSeed);
  });

  it("gives the same file for the same inputs, apart from exportedAt", async () => {
    const body = { signal: goa, geo: "IND", impressions: 5000, seed: 7 };
    const a = await call(body);
    const b = await call(body);
    if (!a.json.ok || !b.json.ok) throw new Error("expected ok");
    const strip = (r: typeof a.json.data) => ({ ...r, exportedAt: "" });
    expect(strip(a.json.data)).toEqual(strip(b.json.data));
  });

  it.each([
    ["invalid JSON", "{nope", 400],
    ["no signal", { geo: "IND" }, 400],
    ["a bad seed", { signal: goa, seed: -1 }, 400],
    ["too few impressions", { signal: goa, impressions: 10 }, 400],
  ])("rejects %s", async (_label, body, status) => {
    const res = await call(body);
    expect(res.status).toBe(status);
    expect(res.json.ok === false && res.json.error.code).toBe("BAD_INPUT");
  });
});
