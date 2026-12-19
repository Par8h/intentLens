import { mulberry32, pickWeighted, type Rng } from "../lib/random";
import { runAuction } from "./auction";
import { buildBidRequest } from "./bidRequest";
import type { AuctionConfig, Campaign, DealsConfig, ExperimentConfig } from "./configSchemas";
import type { ArmResult, AuctionMode, ContextSignal, ExperimentResult, IntentStage } from "./contracts";
import { dealOffersFor } from "./deals";
import { clamp, round } from "./text";

export type ExperimentPage = { sampleId: string; signal: ContextSignal; simulatedDailyImpressions: number };

export type ExperimentInput = {
  pages: ExperimentPage[];
  campaigns: Campaign[];
  auction: AuctionConfig;
  deals: DealsConfig;
  experiment: ExperimentConfig;
  geo: string;
  impressions: number;
  seed: number;
};

type Arm = "treatment" | "control";
type Outcome = { price: number | null; relevance: number; stage: IntentStage; hasContext: boolean };
type Tally = { impressions: number; filled: number; clicks: number; conversions: number; revenue: number; covered: number };

const Z95 = 1.96;

/** Wilson score interval: honest at small counts and near 0, unlike the normal approximation. */
export function wilsonInterval(successes: number, n: number, z = Z95): [number, number] {
  if (n === 0) return [0, 0];
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return [round(Math.max(0, center - half), 6), round(Math.min(1, center + half), 6)];
}

/** Relative change, e.g. 0.18 = +18%. Null when control is 0: there is no baseline. */
export function relativeLift(treatment: number, control: number): number | null {
  return control === 0 ? null : round((treatment - control) / control, 4);
}

/**
 * Pooled two-proportion z statistic (treatment minus control). Used for the
 * verdict: "CIs do not overlap" is far stricter than a 95% test and would call
 * real lifts noise. Null when either arm is empty or the pooled rate is 0 or 1.
 */
export function twoProportionZ(x1: number, n1: number, x2: number, n2: number): number | null {
  if (n1 === 0 || n2 === 0) return null;
  const pooled = (x1 + x2) / (n1 + n2);
  if (pooled === 0 || pooled === 1) return null;
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  return round((x1 / n1 - x2 / n2) / se, 2);
}

// The auction for a page is deterministic, so run it once per page and arm, not per impression.
function outcomeFor(page: ExperimentPage, mode: AuctionMode, input: ExperimentInput): Outcome {
  const { signal } = page;
  const deals = mode === "contextual" ? dealOffersFor(signal, input.geo, input.deals, input.auction) : [];
  const request = buildBidRequest({ signal, mode, geo: input.geo, deals, auction: input.auction });
  const result = runAuction({ request, signal, campaigns: input.campaigns, auction: input.auction, mode });
  const winner = result.candidates.find((c) => c.campaignId === result.winner?.campaignId);
  return {
    price: result.clearingPriceCpm,
    relevance: winner?.relevance ?? 0,
    stage: signal.intent.stage,
    hasContext: mode === "contextual" && signal.source !== "domain_fallback",
  };
}

function jitter(rng: Rng, noise: number): number {
  return 1 + noise * (2 * rng() - 1);
}

function summarise(t: Tally): ArmResult {
  const rate = (num: number, den: number) => ({
    value: den === 0 ? 0 : round(num / den, 6),
    ci95: wilsonInterval(num, den),
  });
  return {
    impressions: t.impressions,
    filled: t.filled,
    clicks: t.clicks,
    conversions: t.conversions,
    ctr: rate(t.clicks, t.filled),
    cvr: rate(t.conversions, t.clicks),
    ecpm: t.impressions === 0 ? 0 : round((t.revenue / t.impressions) * 1000),
    fillRate: t.impressions === 0 ? 0 : round(t.filled / t.impressions, 4),
    coverage: t.impressions === 0 ? 0 : round(t.covered / t.impressions, 4),
  };
}

const pct = (x: number) => `${x >= 0 ? "+" : ""}${Math.round(x * 100)}%`;

function significance(metric: string, z: number | null): string {
  if (z === null) return `There is not enough data to test the ${metric} difference.`;
  return Math.abs(z) >= Z95
    ? `The ${metric} difference is statistically significant at 95% (z = ${z.toFixed(2)}).`
    : `The ${metric} difference is not significant at 95% (z = ${z.toFixed(2)}); try more impressions.`;
}

export function verdictFor(result: Pick<ExperimentResult, "arms" | "lift" | "impressions">): string {
  const { treatment: t, control: c } = result.arms;
  const { lift } = result;
  const ctr = lift.ctr === null ? "CTR (control had no clicks)" : `CTR by ${pct(lift.ctr)}`;
  const ecpm = lift.ecpm === null ? "eCPM (control earned nothing)" : `publisher eCPM by ${pct(lift.ecpm)}`;
  const cvr =
    lift.cvr === null
      ? "Control had no conversions, so conversion lift cannot be computed at this sample size."
      : `Conversion rate changed by ${pct(lift.cvr)}. ${significance("conversion rate", twoProportionZ(t.conversions, t.clicks, c.conversions, c.clicks))}`;
  return [
    `Over ${result.impressions.toLocaleString("en-US")} simulated impressions, contextual changed ${ctr} and ${ecpm} versus control.`,
    significance("CTR", twoProportionZ(t.clicks, t.filled, c.clicks, c.filled)),
    cvr,
    "These numbers come from a model, not traffic; a real holdout test would measure them live.",
  ].join(" ");
}

/** Seeded A/B simulation: same input and seed, same result. */
export function runExperiment(input: ExperimentInput): ExperimentResult {
  const { pages, experiment: cfg, impressions, seed } = input;
  if (pages.length === 0) throw new Error("runExperiment needs at least one page");
  if (!Number.isInteger(impressions) || impressions <= 0) throw new Error("impressions must be a positive integer");

  const outcomes: Record<Arm, Outcome[]> = {
    treatment: pages.map((p) => outcomeFor(p, "contextual", input)),
    control: pages.map((p) => outcomeFor(p, "control", input)),
  };
  const empty = (): Tally => ({ impressions: 0, filled: 0, clicks: 0, conversions: 0, revenue: 0, covered: 0 });
  const tallies: Record<Arm, Tally> = { treatment: empty(), control: empty() };
  const indices = pages.map((_, i) => i);
  const rng = mulberry32(seed);

  for (let i = 0; i < impressions; i++) {
    const arm: Arm = rng() < cfg.treatmentShare ? "treatment" : "control";
    const outcome = outcomes[arm][pickWeighted(rng, indices, (j) => pages[j].simulatedDailyImpressions)];
    const t = tallies[arm];
    t.impressions++;
    if (outcome.hasContext) t.covered++;
    if (outcome.price === null) continue;
    t.filled++;
    t.revenue += outcome.price / 1000;

    const relevance = arm === "treatment" ? outcome.relevance : cfg.controlAssumedRelevance;
    const pClick = clamp(cfg.baseCtr * (1 + cfg.ctrLiftPerRelevance * relevance) * jitter(rng, cfg.noise), 0, 1);
    if (rng() >= pClick) continue;
    t.clicks++;
    const intentFactor = arm === "treatment" ? cfg.cvrLiftPerIntent[outcome.stage] : cfg.controlCvrMultiplier;
    const pConvert = clamp(cfg.baseCvrPerClick * intentFactor * jitter(rng, cfg.noise), 0, 1);
    if (rng() < pConvert) t.conversions++;
  }

  const arms = { treatment: summarise(tallies.treatment), control: summarise(tallies.control) };
  const lift = {
    ctr: relativeLift(arms.treatment.ctr.value, arms.control.ctr.value),
    cvr: relativeLift(arms.treatment.cvr.value, arms.control.cvr.value),
    ecpm: relativeLift(arms.treatment.ecpm, arms.control.ecpm),
  };
  return { seed, impressions, simulated: true, arms, lift, verdict: verdictFor({ arms, lift, impressions }) };
}
