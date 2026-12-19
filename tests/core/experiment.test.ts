import { describe, expect, it } from "vitest";
import { ExperimentResultSchema, type ArmResult } from "@/core/contracts";
import {
  relativeLift,
  runExperiment,
  twoProportionZ,
  verdictFor,
  wilsonInterval,
  type ExperimentInput,
} from "@/core/experiment";
import { airlineSignal, config, goaSignal, makeSignal } from "./helpers";

function input(overrides: Partial<ExperimentInput> = {}): ExperimentInput {
  return {
    pages: [
      { sampleId: "goa-beach-stays", signal: goaSignal, simulatedDailyImpressions: 42000 },
      { sampleId: "airline-emergency-landing", signal: airlineSignal, simulatedDailyImpressions: 65000 },
    ],
    campaigns: config.campaigns,
    auction: config.auction,
    deals: config.deals,
    experiment: config.experiment,
    geo: "IND",
    impressions: 20000,
    seed: 42,
    ...overrides,
  };
}

describe("statistics", () => {
  it("Wilson interval matches a known case (10 of 100)", () => {
    const [lo, hi] = wilsonInterval(10, 100);
    expect(lo).toBeCloseTo(0.0552, 4);
    expect(hi).toBeCloseTo(0.1744, 4);
  });

  it("Wilson interval stays inside [0, 1] at the edges", () => {
    expect(wilsonInterval(0, 0)).toEqual([0, 0]);
    expect(wilsonInterval(0, 50)[0]).toBe(0);
    expect(wilsonInterval(50, 50)[1]).toBe(1);
  });

  it("two-proportion z matches a hand calculation", () => {
    // p1 = 0.002925, p2 = 0.001487, pooled 0.0022 -> z ~ 2.17
    expect(twoProportionZ(29, 9915, 15, 10085)).toBeCloseTo(2.17, 1);
    expect(twoProportionZ(1, 0, 1, 10)).toBeNull();
    expect(twoProportionZ(0, 10, 0, 10)).toBeNull();
  });

  it("relative lift is null without a baseline", () => {
    expect(relativeLift(0.12, 0.1)).toBe(0.2);
    expect(relativeLift(0.08, 0.1)).toBe(-0.2);
    expect(relativeLift(0.1, 0)).toBeNull();
  });
});

describe("runExperiment", () => {
  const result = runExperiment(input());

  it("same seed gives identical output", () => {
    expect(runExperiment(input())).toEqual(result);
  });

  it("a different seed gives different numbers", () => {
    expect(runExperiment(input({ seed: 7 })).arms).not.toEqual(result.arms);
  });

  it("conforms to the contract and is labelled simulated", () => {
    expect(ExperimentResultSchema.parse(result)).toEqual(result);
    expect(result.simulated).toBe(true);
    expect(result.verdict).toMatch(/simulated impressions/);
  });

  it("splits impressions by treatmentShare", () => {
    const { treatment, control } = result.arms;
    expect(treatment.impressions + control.impressions).toBe(20000);
    expect(treatment.impressions / 20000).toBeGreaterThan(0.48);
    expect(treatment.impressions / 20000).toBeLessThan(0.52);
  });

  it("only the treatment arm carries context", () => {
    expect(result.arms.treatment.coverage).toBe(1);
    expect(result.arms.control.coverage).toBe(0);
  });

  it("under the default assumptions, contextual lifts CTR and eCPM", () => {
    expect(result.lift.ctr!).toBeGreaterThan(0);
    expect(result.lift.ecpm!).toBeGreaterThan(0);
    expect(result.arms.treatment.ctr.ci95[0]).toBeLessThanOrEqual(result.arms.treatment.ctr.value);
  });

  it("counts unfilled impressions against fill rate and eCPM", () => {
    // No campaign accepts a high-risk page, and control has a floor above every flat bid.
    const risky = makeSignal({ suitability: { tier: "high_risk" } });
    const auction = { ...config.auction, control: { bidMultiplier: 0.1, floor: 5 } };
    const r = runExperiment(input({ pages: [{ sampleId: "x", signal: risky, simulatedDailyImpressions: 1 }], auction }));
    expect(r.arms.treatment.fillRate).toBe(0);
    expect(r.arms.treatment.ecpm).toBe(0);
    expect(r.arms.control.filled).toBe(0);
    expect(r.lift.ctr).toBeNull();
  });

  it("does not count domain-fallback signals as coverage", () => {
    const fallback = { ...goaSignal, source: "domain_fallback" as const };
    const r = runExperiment(input({ pages: [{ sampleId: "x", signal: fallback, simulatedDailyImpressions: 1 }] }));
    expect(r.arms.treatment.coverage).toBe(0);
  });

  it("validates its inputs", () => {
    expect(() => runExperiment(input({ pages: [] }))).toThrow(/at least one page/);
    expect(() => runExperiment(input({ impressions: 0 }))).toThrow(/positive integer/);
    expect(() => runExperiment(input({ impressions: 1.5 }))).toThrow(/positive integer/);
  });
});

describe("verdictFor", () => {
  const arm = (o: Partial<ArmResult>): ArmResult => ({
    impressions: 1000,
    filled: 1000,
    clicks: 10,
    conversions: 1,
    ctr: { value: 0.01, ci95: [0.005, 0.018] },
    cvr: { value: 0.1, ci95: [0.02, 0.4] },
    ecpm: 1,
    fillRate: 1,
    coverage: 1,
    ...o,
  });

  it("reports a non-significant result and suggests more impressions", () => {
    const v = verdictFor({ impressions: 2000, arms: { treatment: arm({ clicks: 11 }), control: arm({}) }, lift: { ctr: 0.1, cvr: 0, ecpm: 0 } });
    expect(v).toMatch(/CTR difference is not significant at 95%/);
    expect(v).toMatch(/try more impressions/);
  });

  it("reports a significant result", () => {
    const v = verdictFor({ impressions: 2000, arms: { treatment: arm({ clicks: 60 }), control: arm({}) }, lift: { ctr: 5, cvr: 0, ecpm: 0.2 } });
    expect(v).toMatch(/CTR difference is statistically significant at 95% \(z = /);
    expect(v).toMatch(/CTR by \+500%/);
  });

  it("explains lifts that cannot be computed", () => {
    const v = verdictFor({
      impressions: 2000,
      arms: { treatment: arm({}), control: arm({ clicks: 0, conversions: 0, filled: 0 }) },
      lift: { ctr: null, cvr: null, ecpm: null },
    });
    expect(v).toMatch(/control had no clicks/);
    expect(v).toMatch(/cannot be computed/);
    expect(v).toMatch(/control earned nothing/);
    expect(v).toMatch(/not enough data/);
  });
});
