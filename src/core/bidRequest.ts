import type { AuctionConfig } from "./configSchemas";
import type { AuctionMode, BidRequest, ContextSignal, Pmp } from "./contracts";
import { topCategory } from "./taxonomy";
import { fnv1a, round } from "./text";

export type QualityBucket = "high" | "medium" | "low";

export type DealOffer = { id: string; floorCpm: number };

export type BuildBidRequestInput = {
  signal: ContextSignal;
  mode: AuctionMode;
  geo: string;
  /** Packaged deals this page qualifies for (contextual mode only). */
  deals?: DealOffer[];
  auction: AuctionConfig;
};

export function qualityBucket(score: number, auction: AuctionConfig): QualityBucket {
  const q = auction.bidRequest.qualityBuckets;
  if (score >= q.high) return "high";
  if (score >= q.medium) return "medium";
  return "low";
}

/**
 * Contextual floor = tier1 floor x intent multiplier: publishers price pages
 * with buying intent higher. Control has no context, so it gets one flat floor.
 */
export function computeFloor(signal: ContextSignal, mode: AuctionMode, auction: AuctionConfig): number {
  if (mode === "control") return auction.control.floor;
  const tier1 = topCategory(signal.categories).tier1;
  const base = auction.floors.byTier1[tier1] ?? auction.floors.default;
  return round(base * auction.floors.intentMultiplier[signal.intent.stage]);
}

/** Deterministic, so the same page, mode and geo always produce the same request id. */
export function requestIdFor(normalizedUrl: string, mode: AuctionMode, geo: string): string {
  return `req-${fnv1a(`${normalizedUrl}|${mode}|${geo}`).toLowerCase()}`;
}

/** Builds an OpenRTB 2.6-style request. No user object: the MVP never models identity. */
export function buildBidRequest(input: BuildBidRequestInput): BidRequest {
  const { signal, mode, geo, auction } = input;
  const cfg = auction.bidRequest;
  const deals = mode === "contextual" ? (input.deals ?? []) : [];
  const pmp: Pmp | undefined =
    deals.length > 0
      ? { private_auction: 0, deals: deals.map((d) => ({ id: d.id, bidfloor: d.floorCpm, at: 1 as const })) }
      : undefined;

  const site: BidRequest["site"] = { domain: signal.domain, page: signal.normalizedUrl };
  if (mode === "contextual") {
    site.cat = [...new Set(signal.categories.map((c) => c.tier1))];
    site.pagecat = signal.categories.map((c) => c.id);
    site.content = {
      title: signal.title,
      keywords: signal.keywords.join(","),
      language: signal.language,
      data: [
        {
          name: "intentlens",
          segment: [
            { id: `intent:${signal.intent.stage}`, value: signal.intent.confidence.toFixed(2) },
            { id: `suitability:${signal.suitability.tier}` },
            { id: `sentiment:${signal.sentiment}` },
            { id: `quality:${qualityBucket(signal.quality.score, auction)}` },
          ],
        },
      ],
    };
  }

  return {
    id: requestIdFor(signal.normalizedUrl, mode, geo),
    tmax: auction.tmaxMs,
    imp: [
      {
        id: "1",
        banner: { w: cfg.banner.w, h: cfg.banner.h },
        bidfloor: computeFloor(signal, mode, auction),
        bidfloorcur: "USD",
        ...(pmp ? { pmp } : {}),
      },
    ],
    site,
    device: { devicetype: cfg.devicetype, geo: { country: geo } },
    regs: { gdpr: cfg.gdpr },
  };
}
