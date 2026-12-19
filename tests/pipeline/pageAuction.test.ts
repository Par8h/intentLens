import { describe, expect, it } from "vitest";
import { MemoryLruStore } from "@/pipeline/cache";
import { resolveSignal, runPageAuction, type AuctionDeps } from "@/pipeline/pageAuction";
import { bundledSamples, fixtureFor } from "@/pipeline/samples";
import { config, FIXED_NOW } from "./helpers";

function deps(cache = new MemoryLruStore(10)): AuctionDeps {
  return { config, cache, samples: bundledSamples, now: () => FIXED_NOW };
}

describe("resolveSignal (auction path lookup)", () => {
  it("reads a URL the analyzer already cached", async () => {
    const cache = new MemoryLruStore(10);
    const goa = fixtureFor("goa-beach-stays")!;
    const signal = { ...goa, url: "https://live.example/a", normalizedUrl: "https://live.example/a", source: "llm" as const };
    await cache.set("https://live.example/a", signal, 60);
    const r = await resolveSignal({ url: "https://live.example/a/?utm_medium=x", mode: "contextual" }, deps(cache));
    expect(r.from).toBe("cache");
    expect(r.signal.source).toBe("llm");
  });

  it("falls back to the domain signal for an unseen URL, stamped with the injected clock", async () => {
    const r = await resolveSignal({ url: "https://www.unseen.example/x", mode: "control" }, deps());
    expect(r.from).toBe("domain_fallback");
    expect(r.signal.domain).toBe("unseen.example");
    expect(r.signal.processedAt).toBe(new Date(FIXED_NOW).toISOString());
  });

  it("does not write to the cache", async () => {
    const cache = new MemoryLruStore(10);
    await runPageAuction({ url: "https://unseen.example/y", mode: "contextual" }, deps(cache));
    expect(cache.size).toBe(0);
  });
});

describe("runPageAuction", () => {
  it("uses the default geo when none is given", async () => {
    const r = await runPageAuction({ sampleId: "goa-beach-stays", mode: "contextual" }, deps());
    expect(r.bidRequest.device.geo.country).toBe(config.app.defaultGeo);
  });

  it("an unseen URL loses the hotel campaign: the fallback carries no travel context", async () => {
    const r = await runPageAuction({ url: "https://unseen.example/goa", mode: "contextual" }, deps());
    const coastline = r.result.candidates.find((c) => c.campaignId === "coastline-stays");
    expect(coastline?.eligible).toBe(false);
  });

  it("returns the winner's creative, and none when nobody bids", async () => {
    const won = await runPageAuction({ sampleId: "goa-beach-stays", mode: "control", geo: "SGP" }, deps());
    expect(won.winnerAd).toMatchObject({ campaignId: "fizzup-soda", advertiser: won.result.candidates[0].advertiser });
    const empty = await runPageAuction(
      { sampleId: "goa-beach-stays", mode: "contextual" },
      { ...deps(), config: { ...config, campaigns: [] } },
    );
    expect(empty.result.winner).toBeNull();
    expect(empty.winnerAd).toBeNull();
  });
});
