// Prose for How it works, kept as data so the page component stays small.

export const tiers = [
  {
    name: "Tier 0: cache or pre-computed label",
    when: "Every URL already labelled and not expired",
    cost: "Free and instant",
  },
  {
    name: "Tier 1: built-in rules",
    when: "Every new URL, always, as the baseline",
    cost: "A few milliseconds of CPU; no per-call fee",
  },
  {
    name: "Tier 2: LLM",
    when: "High-traffic URLs, low-confidence rule results, and news where a wrong suitability call is costly",
    cost: "Seconds and a per-token fee, so it is rationed",
  },
];

export const rollout = [
  {
    stage: "1. Shadow",
    what: "Label pages and log the segments, but send nothing to buyers.",
    measure: "Coverage, labelling precision against a human-labelled sample, added p99 latency on the bid path.",
    gate: "Latency target met, precision good enough, and no rise in news pages wrongly marked unsafe.",
  },
  {
    stage: "2. Holdout A/B",
    what: "Send context and deals in bid requests, keeping a randomised share of traffic as control.",
    measure: "CTR and conversions (advertiser pixels), publisher eCPM and fill, spend through contextual deals.",
    gate: "eCPM lift with no fill loss, significant at the planned sample size, and buyers using the deals.",
  },
  {
    stage: "3. Vertical expansion",
    what: "Start where intent is clearest and CPMs high (travel), then autos, finance, technology, then more languages.",
    measure: "The same metrics per vertical, each with its own holdout.",
    gate: "Each vertical earns its place on its own lift, not the average.",
  },
];

export const risks = [
  { risk: "A URL nobody has labelled yet", mitigation: "Domain-level fallback label at bid time; the URL is queued for offline labelling." },
  { risk: "Paywalled or JavaScript-only pages", mitigation: "The fetch fails clearly and the page keeps the domain fallback instead of a guessed label." },
  { risk: "Wrong labels", mitigation: "Confidence travels with every label; low confidence raises suitability risk one tier, never silently lowers it." },
  { risk: "Over-blocking news", mitigation: "Suitability tiers instead of keyword blocks, and risk words read in context (a 'crash' in a cricket report is not a safety risk)." },
  { risk: "Sensitive topics (health, finance)", mitigation: "Flagged on the page, used only to keep brands away, never to profile or target people." },
  { risk: "LLM cost, quota and outages", mitigation: "Tiering, caching and a rate limit; any LLM failure falls back to the rules with the reason shown." },
  { risk: "Abuse of the URL fetcher (SSRF)", mitigation: "Only public http(s) addresses, checked again on every redirect, with time and size limits." },
  { risk: "Adding latency to every bid", mitigation: "The bid path is one cache read; classification never runs inside an auction." },
];
