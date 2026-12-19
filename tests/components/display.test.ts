import { describe, expect, it } from "vitest";
import { ciRange, count, money, moneyDelta, ms, pct, ratePct, signedPct } from "@/components/format";
import { conversionNote, experimentPanels, panelMax } from "@/components/experiment/bars";
import { readRunParams, runParamsProblem } from "@/components/experiment/params";
import { jsonLines } from "@/components/jsonLines";
import { runSimulatedExperiment } from "@/pipeline/experimentRun";

describe("format helpers", () => {
  it("formats money, percentages and durations", () => {
    expect(money(4.77)).toBe("$4.77");
    expect(money(null)).toBe("n/a");
    expect(pct(0.824)).toBe("82%");
    expect(ms(12)).toBe("12 ms");
    expect(ms(2340)).toBe("2.3 s");
  });

  it("formats small rates, lifts, intervals and counts", () => {
    expect(ratePct(0.001834)).toBe("0.18%");
    expect(ratePct(0.025, 1)).toBe("2.5%");
    expect(signedPct(0.1843)).toBe("+18.4%");
    expect(signedPct(-0.05)).toBe("-5.0%");
    expect(signedPct(0)).toBe("0.0%");
    expect(signedPct(null)).toBe("n/a");
    expect(ciRange([0.0015, 0.0021])).toBe("0.15% to 0.21%");
    expect(count(20000)).toBe("20,000");
  });

  it("signs clearing-price deltas and handles missing prices", () => {
    expect(moneyDelta(4.77, 0.98)).toBe("+$3.79");
    expect(moneyDelta(0.5, 0.7)).toBe("-$0.20");
    expect(moneyDelta(1, 1)).toBe("$0.00");
    expect(moneyDelta(null, 1)).toBeNull();
  });
});

describe("jsonLines", () => {
  const req = {
    id: "r",
    imp: [{ bidfloor: 1, pmp: { deals: [{ id: "IL-1" }] } }],
    site: { domain: "d", content: { title: "t" } },
  };

  it("round-trips to the same JSON", () => {
    const text = jsonLines(req)
      .map((l) => "  ".repeat(l.depth) + l.text)
      .join("\n");
    expect(JSON.parse(text)).toEqual(req);
  });

  it("highlights every line inside the chosen paths and nothing else", () => {
    const lit = jsonLines(req, ["site.content", "imp[].pmp"])
      .filter((l) => l.highlight)
      .map((l) => l.text);
    expect(lit).toContain('"content": {');
    expect(lit).toContain('"title": "t"');
    expect(lit).toContain('"pmp": {');
    expect(lit).toContain('"id": "IL-1"');
    expect(lit).not.toContain('"domain": "d",');
    expect(lit).not.toContain('"bidfloor": 1,');
  });

  it("drops undefined keys like JSON.stringify does", () => {
    expect(jsonLines({ a: 1, b: undefined }).map((l) => l.text)).toEqual(["{", '"a": 1', "}"]);
  });
});

const limits = { defaultImpressions: 20000, defaultSeed: 42, minImpressions: 1000, maxImpressions: 200000 };

describe("experiment run params", () => {
  const from = (q: string) => {
    const p = new URLSearchParams(q);
    return (k: string) => p.get(k);
  };

  it("reads N and seed from the URL", () => {
    expect(readRunParams(from("n=5000&seed=7"), limits)).toEqual({ impressions: 5000, seed: 7 });
  });

  it("falls back to the defaults for missing, malformed or out-of-range values", () => {
    expect(readRunParams(from(""), limits)).toEqual({ impressions: 20000, seed: 42 });
    expect(readRunParams(from("n=abc&seed=-3"), limits)).toEqual({ impressions: 20000, seed: 42 });
    expect(readRunParams(from("n=999999999&seed=1.5"), limits)).toEqual({ impressions: 20000, seed: 42 });
    expect(readRunParams(from("n=10&seed=99999999999"), limits)).toEqual({ impressions: 20000, seed: 42 });
  });

  it("explains a bad form entry", () => {
    expect(runParamsProblem("20000", "42", limits)).toBeNull();
    expect(runParamsProblem("20k", "42", limits)).toMatch(/Impressions/);
    expect(runParamsProblem("500", "42", limits)).toMatch(/1,000 to 200,000/);
    expect(runParamsProblem("20000", "-1", limits)).toMatch(/Seed/);
  });
});

describe("experiment chart panels", () => {
  it("gives each metric its own scale with headroom above the highest CI bound", () => {
    const panels = experimentPanels(runSimulatedExperiment({ impressions: 20000, seed: 42 }));
    expect(panels.map((p) => p.metric)).toEqual(["CTR", "Conversion rate", "eCPM"]);
    for (const p of panels) {
      for (const b of p.bars) expect(b.ci?.[1] ?? b.value).toBeLessThan(p.max);
    }
  });

  it("never returns a zero axis", () => {
    expect(panelMax([{ arm: "control", value: 0, label: "0" }])).toBe(1);
  });
});

describe("conversion note", () => {
  it("quotes the run's own counts", () => {
    const r = runSimulatedExperiment({ impressions: 20000, seed: 42 });
    const clicks = r.arms.treatment.clicks + r.arms.control.clicks;
    const note = conversionNote(r);
    expect(note).toContain(`from ${clicks} clicks`);
    expect(note).toContain(`(${r.arms.treatment.conversions} contextual, ${r.arms.control.conversions} control)`);
    expect(note).toMatch(/longer test window/);
  });
});
