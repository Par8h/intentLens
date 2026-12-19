import { describe, expect, it } from "vitest";
import { assumptions } from "@/components/overview/assumptions";
import { demoSteps, type DemoFacts } from "@/components/overview/demoSteps";
import { navItems } from "@/components/navItems";
import { getSample } from "@/pipeline/samples";

const facts: DemoFacts = {
  goaIntent: "Comparison",
  goaSuitability: "Low risk",
  newsSuitability: "Medium risk",
  newsBlocked: false,
  ctxWinner: "Coastline Stays",
  ctxPrice: "$4.77",
  ctxViaDeal: "IL-F9EDE820",
  ctlWinner: "FizzUp",
  ctlPrice: "$0.98",
  dealId: "IL-F9EDE820",
  dealReach: "29,400",
  experimentN: 20000,
  experimentSeed: 42,
  ctrLift: "+103.0%",
};

describe("overview demo steps", () => {
  const steps = demoSteps(facts);
  const links = steps.flatMap((s) => [s.href, ...(s.extra ? [s.extra.href] : [])]);

  it("has four numbered steps in order", () => {
    expect(steps.map((s) => s.n)).toEqual([1, 2, 3, 4]);
  });

  it("links only to real screens and real sample pages", () => {
    const routes = new Set(navItems.map((n) => n.href));
    for (const link of links) {
      const url = new URL(link, "http://x");
      expect(routes.has(url.pathname)).toBe(true);
      const sample = url.searchParams.get("sample");
      if (sample) expect(getSample(sample), sample).toBeDefined();
    }
  });

  it("quotes the computed facts rather than fixed numbers", () => {
    const text = JSON.stringify(steps);
    for (const v of ["comparison", "low risk", "medium risk, not blocked", "Simulated CTR lift", "$4.77", "$0.98", "IL-F9EDE820", "29,400", "+103.0%", "n=20000&seed=42"]) expect(text).toContain(v);
  });

  it("lists assumptions", () => {
    expect(assumptions.length).toBeGreaterThanOrEqual(5);
  });
});
