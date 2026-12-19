import { describe, expect, it } from "vitest";
import type { AuctionResponse, ExperimentResult } from "@/core/contracts";
import { assembleRunExport, EXPORT_NOTE, exportFileName } from "@/core/runExport";
import { makeSignal } from "./helpers";

const signal = makeSignal({ title: "12 Goa beach stays: compared on price & quiet!" });

function auction(mode: "contextual" | "control", price: number | null, advertiser: string | null): AuctionResponse {
  return {
    bidRequest: {
      id: "req-1",
      tmax: 200,
      imp: [{ id: "1", banner: { w: 300, h: 250 }, bidfloor: 1, bidfloorcur: "USD" }],
      site: { domain: "example-site.com", page: signal.url },
      device: { devicetype: 2, geo: { country: "IND" } },
      regs: { gdpr: 0 },
    },
    result: {
      requestId: "req-1",
      mode,
      floorCpm: 1,
      candidates: [],
      winner: price === null ? null : { campaignId: "c1", bidCpm: price },
      clearingPriceCpm: price,
      signalSource: "fixture",
      timingsMs: { cacheLookup: 1, auction: 1 },
    },
    signalFrom: "client",
    signal,
    winnerAd: advertiser ? { campaignId: "c1", advertiser, name: "n", headline: "h", body: "b", cta: "c" } : null,
  };
}

const rate = { value: 0.01, ci95: [0.005, 0.015] as [number, number] };
const arm = { impressions: 10, filled: 10, clicks: 1, conversions: 0, ctr: rate, cvr: rate, ecpm: 2, fillRate: 1, coverage: 1 };
const experiment: ExperimentResult = {
  seed: 42,
  impressions: 1000,
  simulated: true,
  arms: { treatment: arm, control: arm },
  lift: { ctr: 0.2, cvr: null, ecpm: 0.1 },
  verdict: "Lift",
};

describe("assembleRunExport", () => {
  it("bundles the run with inputs, a summary and the simulated label", () => {
    const out = assembleRunExport({
      appVersion: "0.1.0",
      exportedAt: "2026-12-20T10:00:00.000Z",
      geo: "IND",
      impressions: 1000,
      seed: 42,
      signal,
      contextual: auction("contextual", 4.77, "Coastline Stays"),
      control: auction("control", null, null),
      experiment,
    });
    expect(out).toMatchObject({ kind: "intentlens-run", simulated: true, note: EXPORT_NOTE, schemaVersion: 1 });
    expect(out.inputs).toEqual({ page: { url: signal.url, title: signal.title }, geo: "IND", impressions: 1000, seed: 42 });
    expect(out.summary).toEqual({
      contextualClearingCpm: 4.77,
      controlClearingCpm: null,
      contextualWinner: "Coastline Stays",
      controlWinner: null,
      ctrLift: 0.2,
      verdict: "Lift",
    });
  });

  it("rejects a bad timestamp", () => {
    expect(() =>
      assembleRunExport({
        appVersion: "0.1.0",
        exportedAt: "yesterday",
        geo: "IND",
        impressions: 1000,
        seed: 42,
        signal,
        contextual: auction("contextual", 1, "A"),
        control: auction("control", 1, "B"),
        experiment,
      }),
    ).toThrow();
  });
});

describe("exportFileName", () => {
  it("uses the date and a slug of the title, cut to 40 characters", () => {
    expect(exportFileName(signal, "2026-12-20T10:00:00.000Z")).toBe("intentlens-run-2026-12-20-12-goa-beach-stays-compared-on-price-qui.json");
  });
  it("falls back to 'page' for a title with no letters", () => {
    expect(exportFileName(makeSignal({ title: "!!!" }), "2026-12-20T10:00:00.000Z")).toBe("intentlens-run-2026-12-20-page.json");
  });
});
