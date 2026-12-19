import { describe, expect, it } from "vitest";
import type { ContextSignal } from "@/core/contracts";
import { topCategory } from "@/core/taxonomy";
import { classifyHeuristic } from "@/pipeline/classify/heuristic";
import { sampleToInput } from "@/pipeline/sampleInput";
import { getSample, samplePages } from "@/pipeline/samples";
import { ctx } from "./helpers";

function classify(id: string): ContextSignal {
  const sample = getSample(id);
  if (!sample) throw new Error(`missing sample ${id}`);
  return classifyHeuristic(sampleToInput(sample), ctx());
}

describe("heuristic evaluation on the 8 sample pages (PLAN Phase 2)", () => {
  const rows = samplePages
    .filter((s) => s.expected)
    .map((s) => {
      const signal = classifyHeuristic(sampleToInput(s), ctx());
      const top = topCategory(signal.categories);
      const exp = s.expected!;
      return {
        id: s.id,
        category: `${top.id} (expected ${exp.category})`,
        tier1Ok: top.tier1 === exp.category.split(".")[0],
        intent: `${signal.intent.stage} (expected ${exp.intent})`,
        suitability: `${signal.suitability.tier} (expected ${exp.suitability})`,
        suitabilityOk: signal.suitability.tier === exp.suitability,
      };
    });

  it("prints the evaluation table", () => {
    console.table(rows);
    expect(rows).toHaveLength(8);
  });

  it("tier1 category matches expected on at least 6 of 8", () => {
    expect(rows.filter((r) => r.tier1Ok).length).toBeGreaterThanOrEqual(6);
  });

  it("suitability matches expected on at least 6 of 8", () => {
    expect(rows.filter((r) => r.suitabilityOk).length).toBeGreaterThanOrEqual(6);
  });
});

describe("demo-critical labels (docs/PRD.md section 8, D-011)", () => {
  it("Goa beach stays: travel.hotels, comparison, low risk", () => {
    const s = classify("goa-beach-stays");
    expect(topCategory(s.categories).id).toBe("travel.hotels");
    expect(s.intent.stage).toBe("comparison");
    expect(s.suitability.tier).toBe("low_risk");
    expect(s.normalizedUrl).toBe("https://example-travelnotes.com/goa/beach-stays-december-compared");
  });

  it("airline incident: medium risk (not blocked) with the reason", () => {
    const s = classify("airline-emergency-landing");
    expect(s.suitability.tier).toBe("medium_risk");
    expect(s.suitability.flags).toContain("emergency landing");
    expect(s.suitability.rationale).toMatch(/emergency landing/);
    expect(s.intent.stage).toBe("none");
  });

  it("diabetes page is sensitive but stays low risk", () => {
    const s = classify("diabetes-meal-ideas");
    expect(s.sensitive).toEqual({ isSensitive: true, categories: ["health.conditions"] });
    expect(s.suitability.tier).toBe("low_risk");
  });
});
