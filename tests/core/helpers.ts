import { ContextSignalSchema, type ContextSignal } from "@/core/contracts";
import { config } from "@/lib/config";

export { config };

type Overrides = Partial<Omit<ContextSignal, "intent" | "suitability" | "sensitive" | "quality">> & {
  intent?: Partial<ContextSignal["intent"]>;
  suitability?: Partial<ContextSignal["suitability"]>;
  sensitive?: Partial<ContextSignal["sensitive"]>;
  quality?: Partial<ContextSignal["quality"]>;
};

/** A schema-valid signal; tests override only what they care about. */
export function makeSignal(o: Overrides = {}): ContextSignal {
  const base: ContextSignal = {
    schemaVersion: 1,
    url: "https://example-site.com/page",
    normalizedUrl: "https://example-site.com/page",
    domain: "example-site.com",
    title: "A test page",
    language: "en",
    summary: "A page used in tests.",
    categories: [{ id: "travel.hotels", name: "Hotels and stays", tier1: "travel", confidence: 0.8 }],
    keywords: [],
    entities: [],
    sentiment: "neutral",
    sentimentScore: 0,
    intent: { stage: "research", confidence: 0.7, rationale: "test" },
    suitability: { tier: "low_risk", flags: [], rationale: "test" },
    sensitive: { isSensitive: false, categories: [] },
    quality: { score: 75, signals: [] },
    source: "fixture",
    processedAt: "2026-12-19T00:00:00.000Z",
    latencyMs: 5,
    ttlSeconds: 86400,
  };
  return ContextSignalSchema.parse({
    ...base,
    ...o,
    intent: { ...base.intent, ...o.intent },
    suitability: { ...base.suitability, ...o.suitability },
    sensitive: { ...base.sensitive, ...o.sensitive },
    quality: { ...base.quality, ...o.quality },
  });
}

/** The demo's travel page: comparison intent, low risk. */
export const goaSignal = makeSignal({
  url: "https://example-travelnotes.com/goa/beach-stays-december-compared?utm_source=newsletter",
  normalizedUrl: "https://example-travelnotes.com/goa/beach-stays-december-compared",
  domain: "example-travelnotes.com",
  title: "12 Goa beach stays for December, compared on price and quiet",
  categories: [
    { id: "travel.hotels", name: "Hotels and stays", tier1: "travel", confidence: 0.82 },
    { id: "travel.destinations", name: "Destinations", tier1: "travel", confidence: 0.55 },
  ],
  keywords: ["goa", "beach", "stay", "homestay", "villa", "december"],
  sentiment: "positive",
  sentimentScore: 0.5,
  intent: { stage: "comparison", confidence: 0.8 },
  quality: { score: 82 },
});

/** The demo's hard-news page: medium risk, not blocked. */
export const airlineSignal = makeSignal({
  url: "https://example-dailywire.com/news/flight-emergency-landing-bengaluru",
  normalizedUrl: "https://example-dailywire.com/news/flight-emergency-landing-bengaluru",
  domain: "example-dailywire.com",
  title: "Bengaluru-bound flight makes emergency landing after engine warning",
  categories: [
    { id: "news.incidents", name: "Incidents and accidents", tier1: "news", confidence: 0.7 },
    { id: "travel.air", name: "Air travel", tier1: "travel", confidence: 0.6 },
  ],
  keywords: ["flight", "emergency landing", "passengers"],
  sentiment: "negative",
  sentimentScore: -0.4,
  intent: { stage: "none", confidence: 0.8 },
  suitability: { tier: "medium_risk", flags: ["emergency landing"] },
  quality: { score: 70 },
});

export const campaign = (id: string) => {
  const c = config.campaigns.find((x) => x.id === id);
  if (!c) throw new Error(`No campaign ${id}`);
  return c;
};
