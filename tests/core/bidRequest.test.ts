import { describe, expect, it } from "vitest";
import { buildBidRequest, computeFloor, qualityBucket, requestIdFor } from "@/core/bidRequest";
import { BidRequestSchema } from "@/core/contracts";
import { dealOffersFor } from "@/core/deals";
import { airlineSignal, config, goaSignal, makeSignal } from "./helpers";

const auction = config.auction;

describe("buildBidRequest", () => {
  const deals = dealOffersFor(goaSignal, "IND", config.deals, auction);
  const contextual = buildBidRequest({ signal: goaSignal, mode: "contextual", geo: "IND", deals, auction });

  it("matches the snapshot for the Goa page in contextual mode", () => {
    expect(contextual).toMatchSnapshot();
  });

  it("conforms to the BidRequest contract", () => {
    expect(BidRequestSchema.parse(contextual)).toEqual(contextual);
  });

  it("carries context segments, categories and a deal, but no IAB cattax or user", () => {
    expect(contextual.site.cat).toEqual(["travel"]);
    expect(contextual.site.pagecat).toEqual(["travel.hotels", "travel.destinations"]);
    expect(contextual.site.content?.data[0].segment.map((s) => s.id)).toEqual([
      "intent:comparison",
      "suitability:low_risk",
      "sentiment:positive",
      "quality:high",
    ]);
    expect(contextual.site.cattax).toBeUndefined();
    expect(contextual).not.toHaveProperty("user");
    expect(contextual.imp[0].pmp?.deals).toEqual([{ id: "IL-F9EDE820", bidfloor: 1.56, at: 1 }]);
    expect(contextual.site.page).toBe(goaSignal.normalizedUrl); // no tracking params leak
  });

  it("control mode sends no page context and no deals", () => {
    const control = buildBidRequest({ signal: goaSignal, mode: "control", geo: "IND", deals, auction });
    expect(control.site).toEqual({ domain: "example-travelnotes.com", page: goaSignal.normalizedUrl });
    expect(control.imp[0].pmp).toBeUndefined();
    expect(control.imp[0].bidfloor).toBe(auction.control.floor);
    expect(BidRequestSchema.parse(control)).toEqual(control);
  });

  it("gives a stable id per page, mode and geo", () => {
    const again = buildBidRequest({ signal: goaSignal, mode: "contextual", geo: "IND", deals, auction });
    expect(again.id).toBe(contextual.id);
    expect(requestIdFor(goaSignal.normalizedUrl, "control", "IND")).not.toBe(contextual.id);
    expect(contextual.id).toMatch(/^req-[0-9a-f]{8}$/);
  });
});

describe("computeFloor", () => {
  it("multiplies the tier1 floor by the intent multiplier", () => {
    expect(computeFloor(goaSignal, "contextual", auction)).toBe(1.38);
    expect(computeFloor(airlineSignal, "contextual", auction)).toBe(0.7);
    const buyer = makeSignal({
      categories: [{ id: "finance.investing", name: "Investing", tier1: "finance", confidence: 0.9 }],
      intent: { stage: "purchase_ready" },
    });
    expect(computeFloor(buyer, "contextual", auction)).toBe(1.95); // 1.5 * 1.3
  });

  it("uses the default floor for a tier1 without its own", () => {
    const odd = makeSignal({ categories: [{ id: "misc.other", name: "Other", tier1: "misc", confidence: 0.5 }] });
    expect(computeFloor(odd, "contextual", auction)).toBe(0.84); // 0.8 * research 1.05
  });
});

describe("qualityBucket", () => {
  it("buckets by the configured thresholds", () => {
    expect(qualityBucket(70, auction)).toBe("high");
    expect(qualityBucket(69, auction)).toBe("medium");
    expect(qualityBucket(40, auction)).toBe("medium");
    expect(qualityBucket(39, auction)).toBe("low");
  });
});
