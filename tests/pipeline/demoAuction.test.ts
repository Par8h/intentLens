import { describe, expect, it } from "vitest";
import type { AuctionMode, ContextSignal } from "@/core/contracts";
import { runExperiment } from "@/core/experiment";
import { MemoryLruStore } from "@/pipeline/cache";
import { runPageAuction } from "@/pipeline/pageAuction";
import { bundledSamples, fixtureFor, samplePages } from "@/pipeline/samples";
import { config, FIXED_NOW } from "./helpers";

function fixture(id: string): ContextSignal {
  const f = fixtureFor(id);
  if (!f) throw new Error(`missing fixture ${id}`);
  return f;
}

// Goes through the same function /api/auction calls, so these numbers lock the route path.
async function auction(sampleId: string, mode: AuctionMode) {
  const deps = { config, cache: new MemoryLruStore(10), samples: bundledSamples, now: () => FIXED_NOW };
  return (await runPageAuction({ sampleId, mode }, deps)).result;
}

// Real fixtures, not hand-made signals: the demo script (docs/PRD.md section 8) runs on these.
describe("demo auction on the committed Goa fixture (D-011, D-015)", () => {
  it("contextual: Coastline Stays wins through the seed deal", async () => {
    const r = await auction("goa-beach-stays", "contextual");
    expect(r.winner).toMatchObject({ campaignId: "coastline-stays", viaDeal: "IL-F9EDE820" });
    // Moves when fixtures are regenerated: $4.60 hand-made (D-011), $4.66 heuristic
    // (D-012), $4.77 with Gemini labels (D-015).
    expect(r.clearingPriceCpm).toBe(4.77);
  });

  it("control: run-of-network FizzUp wins at a lower price", async () => {
    const r = await auction("goa-beach-stays", "control");
    expect(r.winner?.campaignId).toBe("fizzup-soda");
    expect(r.clearingPriceCpm).toBe(0.98);
  });

  it("experiment over the 8 fixtures shows a positive CTR lift at the defaults", () => {
    const res = runExperiment({
      pages: samplePages.map((s) => ({
        sampleId: s.id,
        signal: fixture(s.id),
        simulatedDailyImpressions: s.simulatedDailyImpressions,
      })),
      campaigns: config.campaigns,
      auction: config.auction,
      deals: config.deals,
      experiment: config.experiment,
      geo: config.app.defaultGeo,
      impressions: config.experiment.defaultImpressions,
      seed: config.experiment.defaultSeed,
    });
    expect(res.lift.ctr).toBeGreaterThan(0);
  });
});
