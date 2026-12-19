import type { AuctionConfig, Campaign } from "./configSchemas";
import type { AuctionMode, AuctionResult, BidRequest, Candidate, ContextSignal } from "./contracts";
import { evaluateCampaign, geoExclusion } from "./targeting";
import { clamp, round } from "./text";

export type RunAuctionInput = {
  request: BidRequest;
  /** Pre-computed signal from cache or fixtures: the auction never classifies (D-004). */
  signal: ContextSignal;
  campaigns: Campaign[];
  auction: AuctionConfig;
  mode: AuctionMode;
};

/** bid = base x clamp(min + relevance, min, max) x intent modifier x (negative-sentiment modifier). */
export function computeBid(campaign: Campaign, relevance: number, signal: ContextSignal, auction: AuctionConfig): number {
  const { minMultiplier, maxMultiplier } = auction.bidFormula;
  const sentimentFactor = signal.sentiment === "negative" ? auction.negativeSentimentModifier : 1;
  return round(
    campaign.baseBidCpm *
      clamp(minMultiplier + relevance, minMultiplier, maxMultiplier) *
      auction.intentModifiers[signal.intent.stage] *
      sentimentFactor,
  );
}

const money = (n: number) => `$${n.toFixed(2)}`;

function contextualCandidate(c: Campaign, input: RunAuctionInput, floor: number): Candidate {
  const { request, signal, auction } = input;
  const base = { campaignId: c.id, advertiser: c.advertiser };
  const target = evaluateCampaign(c, signal, request.device.geo.country, auction);
  if (!target.eligible) return { ...base, eligible: false, reasons: target.reasons, relevance: 0, bidCpm: 0 };

  const bidCpm = computeBid(c, target.relevance, signal, auction);
  const reasons = [...target.reasons, `Relevance ${target.relevance.toFixed(2)} -> bid ${money(bidCpm)}`];
  const deal = request.imp[0].pmp?.deals.find((d) => c.dealIds?.includes(d.id));
  if (deal) {
    if (bidCpm >= deal.bidfloor) {
      reasons.push(`Bidding through deal ${deal.id} (deal floor ${money(deal.bidfloor)})`);
      return { ...base, eligible: true, reasons, relevance: target.relevance, bidCpm, viaDeal: deal.id };
    }
    reasons.push(`Bid below deal ${deal.id} floor ${money(deal.bidfloor)}; competing in the open auction`);
  }
  if (bidCpm < floor) {
    reasons.push(`Excluded: bid ${money(bidCpm)} below floor ${money(floor)}`);
    return { ...base, eligible: false, reasons, relevance: target.relevance, bidCpm };
  }
  return { ...base, eligible: true, reasons, relevance: target.relevance, bidCpm };
}

/**
 * Control = today's non-contextual buying: run-of-network or a site list. With no
 * page context, brand-safety rules cannot run, which is part of the point.
 */
function controlCandidate(c: Campaign, input: RunAuctionInput, floor: number): Candidate {
  const { request, auction } = input;
  const base = { campaignId: c.id, advertiser: c.advertiser, relevance: 0 };
  const geoReason = geoExclusion(c, request.device.geo.country);
  if (geoReason) return { ...base, eligible: false, reasons: [geoReason], bidCpm: 0 };

  const domain = request.site.domain;
  let access: string;
  if (c.targeting.categoriesInclude.length === 0) access = "Control: run-of-network campaign";
  else if (c.targeting.domainsInclude?.includes(domain)) access = `Control: site list includes ${domain}`;
  else {
    const reason = `Excluded: targets page context (${c.targeting.categoriesInclude.join(", ")}) that control mode cannot see`;
    return { ...base, eligible: false, reasons: [reason], bidCpm: 0 };
  }

  const bidCpm = round(c.baseBidCpm * auction.control.bidMultiplier);
  const reasons = [access, "Brand-safety filters not applied: no page context", `Flat bid ${money(bidCpm)}`];
  if (bidCpm < floor) {
    reasons.push(`Excluded: bid ${money(bidCpm)} below floor ${money(floor)}`);
    return { ...base, eligible: false, reasons, bidCpm };
  }
  return { ...base, eligible: true, reasons, bidCpm };
}

// Highest bid wins; ties go to the more relevant ad, then to the id so results never flicker.
function rank(a: Candidate, b: Candidate): number {
  return b.bidCpm - a.bidCpm || b.relevance - a.relevance || a.campaignId.localeCompare(b.campaignId);
}

/** First-price auction: the winner pays its own bid. */
export function runAuction(input: RunAuctionInput): AuctionResult {
  const { request, signal, campaigns, auction, mode } = input;
  const floorCpm = request.imp[0].bidfloor;
  const build = mode === "contextual" ? contextualCandidate : controlCandidate;
  const candidates = campaigns.map((c) => build(c, input, floorCpm));

  const eligible = candidates.filter((c) => c.eligible);
  const dealBids = eligible.filter((c) => c.viaDeal);
  const pool = auction.dealPriority && dealBids.length > 0 ? dealBids : eligible;
  const best = [...pool].sort(rank)[0];

  return {
    requestId: request.id,
    mode,
    floorCpm,
    candidates: [...candidates].sort((a, b) => Number(b.eligible) - Number(a.eligible) || rank(a, b)),
    winner: best ? { campaignId: best.campaignId, bidCpm: best.bidCpm, ...(best.viaDeal ? { viaDeal: best.viaDeal } : {}) } : null,
    clearingPriceCpm: best ? best.bidCpm : null,
    signalSource: signal.source,
    timingsMs: { ...auction.simulatedTimingsMs },
  };
}
