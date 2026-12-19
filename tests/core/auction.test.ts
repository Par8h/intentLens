import { describe, expect, it } from "vitest";
import { computeBid, runAuction } from "@/core/auction";
import { buildBidRequest } from "@/core/bidRequest";
import type { AuctionMode, ContextSignal } from "@/core/contracts";
import { dealOffersFor } from "@/core/deals";
import { airlineSignal, campaign, config, goaSignal, makeSignal } from "./helpers";

function auctionFor(signal: ContextSignal, mode: AuctionMode, opts: { geo?: string; auction?: typeof config.auction } = {}) {
  const geo = opts.geo ?? "IND";
  const auction = opts.auction ?? config.auction;
  const deals = dealOffersFor(signal, geo, config.deals, auction);
  const request = buildBidRequest({ signal, mode, geo, deals, auction });
  return runAuction({ request, signal, campaigns: config.campaigns, auction, mode });
}

const candidate = (r: ReturnType<typeof auctionFor>, id: string) => r.candidates.find((c) => c.campaignId === id)!;

describe("computeBid", () => {
  it("applies the formula from config", () => {
    // 2.8 * (0.5 + 0.928) * 1.15 (comparison)
    expect(computeBid(campaign("coastline-stays"), 0.928, goaSignal, config.auction)).toBe(4.6);
  });

  it("clamps the multiplier and discounts negative pages", () => {
    const neutral = makeSignal({ intent: { stage: "inspiration" } });
    const negative = makeSignal({ intent: { stage: "inspiration" }, sentiment: "negative" });
    const c = campaign("fizzup-soda");
    expect(computeBid(c, 5, neutral, config.auction)).toBe(2.1); // 1.4 * 1.5 cap
    expect(computeBid(c, 0, negative, config.auction)).toBe(0.56); // 1.4 * 0.5 * 0.8
  });
});

describe("contextual auction on the Goa travel page", () => {
  const result = auctionFor(goaSignal, "contextual");

  it("uses the tier1 floor times the intent multiplier", () => {
    expect(result.floorCpm).toBe(1.38); // travel 1.2 * comparison 1.15
  });

  it("lets the hotel campaign win through the seed deal at first price", () => {
    expect(result.winner).toEqual({ campaignId: "coastline-stays", bidCpm: 4.6, viaDeal: "IL-F9EDE820" });
    expect(result.clearingPriceCpm).toBe(4.6);
  });

  it("lists every campaign, eligible ones first, with reasons", () => {
    expect(result.candidates).toHaveLength(config.campaigns.length);
    expect(result.candidates[0].campaignId).toBe("coastline-stays");
    const finance = candidate(result, "northstar-invest");
    expect(finance.eligible).toBe(false);
    expect(finance.reasons[0]).toMatch(/^Excluded: no page category matches/);
  });

  it("reports the signal source and simulated timings", () => {
    expect(result.signalSource).toBe("fixture");
    expect(result.timingsMs).toEqual(config.auction.simulatedTimingsMs);
    expect(result.mode).toBe("contextual");
  });
});

describe("control mode (no page context)", () => {
  const contextual = auctionFor(goaSignal, "contextual");
  const control = auctionFor(goaSignal, "control");

  it("only lets run-of-network campaigns bid, at a flat multiplier and floor", () => {
    expect(control.floorCpm).toBe(config.auction.control.floor);
    expect(control.winner).toEqual({ campaignId: "fizzup-soda", bidCpm: 0.98 });
    expect(candidate(control, "coastline-stays").reasons[0]).toMatch(/control mode cannot see/);
    expect(control.candidates.every((c) => c.relevance === 0)).toBe(true);
  });

  it("demo step 3: the winner changes and the clearing price rises with context", () => {
    expect(contextual.winner?.campaignId).not.toBe(control.winner?.campaignId);
    expect(contextual.clearingPriceCpm!).toBeGreaterThan(control.clearingPriceCpm!);
  });

  it("cannot apply brand safety: the soda ad lands on the incident story", () => {
    expect(auctionFor(airlineSignal, "control").winner?.campaignId).toBe("fizzup-soda");
    expect(candidate(auctionFor(airlineSignal, "contextual"), "fizzup-soda").eligible).toBe(false);
  });

  it("admits a campaign whose site list includes the page domain", () => {
    const c = campaign("coastline-stays");
    const siteList = { ...c, targeting: { ...c.targeting, domainsInclude: ["example-travelnotes.com"] } };
    const request = buildBidRequest({ signal: goaSignal, mode: "control", geo: "IND", auction: config.auction });
    const r = runAuction({ request, signal: goaSignal, campaigns: [siteList], auction: config.auction, mode: "control" });
    expect(r.winner?.campaignId).toBe("coastline-stays");
    expect(r.candidates[0].reasons[0]).toBe("Control: site list includes example-travelnotes.com");
  });

  it("still applies geo", () => {
    const r = auctionFor(goaSignal, "control", { geo: "USA" });
    expect(candidate(r, "coastline-stays").reasons).toEqual(["Excluded: geo USA not in targeting (IND)"]);
  });

  it("drops bids under the control floor", () => {
    const auction = { ...config.auction, control: { bidMultiplier: 0.1, floor: 0.8 } };
    const r = auctionFor(goaSignal, "control", { auction });
    expect(r.winner).toBeNull();
    expect(r.clearingPriceCpm).toBeNull();
  });
});

describe("deal priority and floors", () => {
  it("airline news: medium risk page is served by a tolerant brand, not blocked", () => {
    const r = auctionFor(airlineSignal, "contextual");
    expect(r.floorCpm).toBe(0.7); // news 0.7 * none 1.0
    expect(r.winner?.campaignId).toBe("brightwire-news");
    expect(candidate(r, "skyhop-air").eligible).toBe(false);
  });

  it("deal bids beat higher open bids when dealPriority is on, not when off", () => {
    const rich = { ...campaign("skyhop-air"), id: "rich-open", baseBidCpm: 20, dealIds: [] };
    const signal = makeSignal({
      categories: [{ id: "travel.destinations", name: "Destinations", tier1: "travel", confidence: 0.9 }],
      keywords: ["goa", "beach", "stay"],
      intent: { stage: "comparison" },
    });
    const campaigns = [campaign("coastline-stays"), rich];
    const deals = dealOffersFor(signal, "IND", config.deals, config.auction);
    const request = buildBidRequest({ signal, mode: "contextual", geo: "IND", deals, auction: config.auction });
    const on = runAuction({ request, signal, campaigns, auction: config.auction, mode: "contextual" });
    expect(on.winner?.campaignId).toBe("coastline-stays");
    const offAuction = { ...config.auction, dealPriority: false };
    const off = runAuction({ request, signal, campaigns, auction: offAuction, mode: "contextual" });
    expect(off.winner?.campaignId).toBe("rich-open");
  });

  it("falls back to the open auction when a bid is under the deal floor", () => {
    const cheap = { ...campaign("coastline-stays"), baseBidCpm: 1.0 };
    const request = buildBidRequest({
      signal: goaSignal,
      mode: "contextual",
      geo: "IND",
      deals: [{ id: "IL-F9EDE820", floorCpm: 9 }],
      auction: config.auction,
    });
    const r = runAuction({ request, signal: goaSignal, campaigns: [cheap], auction: config.auction, mode: "contextual" });
    expect(r.winner?.viaDeal).toBeUndefined();
    expect(r.winner?.campaignId).toBe("coastline-stays");
    expect(r.candidates[0].reasons.some((x) => x.includes("competing in the open auction"))).toBe(true);
  });

  it("excludes open bids below the floor", () => {
    const cheap = { ...campaign("wanderly-luggage"), baseBidCpm: 0.5 };
    const request = buildBidRequest({ signal: goaSignal, mode: "contextual", geo: "IND", auction: config.auction });
    const r = runAuction({ request, signal: goaSignal, campaigns: [cheap], auction: config.auction, mode: "contextual" });
    expect(r.winner).toBeNull();
    expect(r.candidates[0].reasons.at(-1)).toMatch(/^Excluded: bid \$0\.\d\d below floor \$1\.38$/);
  });

  it("breaks ties by relevance, then by id", () => {
    const a = { ...campaign("fizzup-soda"), id: "b-soda" };
    const b = { ...campaign("fizzup-soda"), id: "a-soda" };
    const request = buildBidRequest({ signal: goaSignal, mode: "control", geo: "IND", auction: config.auction });
    const r = runAuction({ request, signal: goaSignal, campaigns: [a, b], auction: config.auction, mode: "control" });
    expect(r.winner?.campaignId).toBe("a-soda");
  });
});
