import { runAuction } from "@/core/auction";
import { buildBidRequest } from "@/core/bidRequest";
import type {
  AdCreative,
  AuctionRequest,
  AuctionResponse,
  ContextSignal,
  ErrorCode,
  SignalOrigin,
} from "@/core/contracts";
import { dealOffersFor } from "@/core/deals";
import { domainFallbackSignal } from "@/core/domainFallback";
import { domainOf, InvalidUrlError, normalizeUrl } from "@/core/url";
import { config as appConfig, type Config } from "@/lib/config";
import { sharedSignalCache } from "./analyzePage";
import type { CacheStore } from "./cache";
import { bundledSamples, type SampleSource } from "./samples";

export class AuctionInputError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AuctionInputError";
  }
}

export type AuctionDeps = {
  config: Pick<Config, "app" | "taxonomy" | "campaigns" | "auction" | "deals">;
  /** Read only: the auction path never writes, fetches or classifies (D-004). */
  cache: CacheStore;
  samples: SampleSource;
  now: () => number;
};

export function defaultAuctionDeps(): AuctionDeps {
  return { config: appConfig, cache: sharedSignalCache(), samples: bundledSamples, now: Date.now };
}

type Resolved = { signal: ContextSignal; from: SignalOrigin };

/** Finds a signal that already exists: client copy, fixture or cache, else the domain fallback. */
export async function resolveSignal(input: AuctionRequest, deps: AuctionDeps): Promise<Resolved> {
  if ("signal" in input) return { signal: input.signal, from: "client" };

  if ("sampleId" in input) {
    const fixture = deps.samples.fixtureFor(input.sampleId);
    if (!fixture) throw new AuctionInputError("NOT_FOUND", `No sample page with id "${input.sampleId}"`);
    return { signal: fixture, from: "fixture" };
  }

  let normalizedUrl: string;
  let domain: string;
  try {
    normalizedUrl = normalizeUrl(input.url);
    domain = domainOf(input.url);
  } catch (err) {
    if (err instanceof InvalidUrlError) {
      throw new AuctionInputError("BAD_INPUT", "Enter a full web address starting with http:// or https://");
    }
    throw err;
  }
  const cached = await deps.cache.get(normalizedUrl);
  if (cached) return { signal: cached, from: "cache" };
  const sample = deps.samples.sampleForUrl(normalizedUrl);
  const fixture = sample ? deps.samples.fixtureFor(sample.id) : null;
  if (fixture) return { signal: fixture, from: "fixture" };

  const page = { url: input.url.trim(), normalizedUrl, domain };
  const processedAt = new Date(deps.now()).toISOString();
  return {
    signal: domainFallbackSignal(page, processedAt, deps.config.auction, deps.config.taxonomy),
    from: "domain_fallback",
  };
}

function creativeFor(campaignId: string | undefined, deps: AuctionDeps): AdCreative | null {
  const c = deps.config.campaigns.find((x) => x.id === campaignId);
  if (!c) return null;
  return { campaignId: c.id, advertiser: c.advertiser, name: c.name, ...c.creative };
}

/** Real-time world: signal lookup -> seed deal offers -> bid request -> first-price auction. */
export async function runPageAuction(input: AuctionRequest, deps: AuctionDeps = defaultAuctionDeps()): Promise<AuctionResponse> {
  const { config } = deps;
  const geo = input.geo ?? config.app.defaultGeo;
  const { mode } = input;
  const { signal, from } = await resolveSignal(input, deps);

  const deals = mode === "contextual" ? dealOffersFor(signal, geo, config.deals, config.auction) : [];
  const bidRequest = buildBidRequest({ signal, mode, geo, deals, auction: config.auction });
  const result = runAuction({ request: bidRequest, signal, campaigns: config.campaigns, auction: config.auction, mode });

  return { bidRequest, result, signalFrom: from, signal, winnerAd: creativeFor(result.winner?.campaignId, deps) };
}
