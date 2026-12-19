import { describe, expect, it } from "vitest";
import { compareSignals } from "@/core/compareSignals";
import { makeSignal } from "./helpers";

describe("compareSignals", () => {
  it("agrees on every single-value field for identical labels", () => {
    const s = makeSignal({ keywords: ["goa", "beach"] });
    const { agreement, fields } = compareSignals(s, s);
    expect(agreement).toEqual({ agreed: 6, total: 6 });
    expect(fields.find((f) => f.field === "keywords")).toMatchObject({ agree: null, label: "Keywords (2 of 2 shared)" });
  });

  it("marks differing fields and lists shared keywords first, case-insensitively", () => {
    const h = makeSignal({ keywords: ["hotel", "Goa", "price"], intent: { stage: "research" } });
    const l = makeSignal({
      keywords: ["goa", "beach"],
      intent: { stage: "comparison" },
      suitability: { tier: "medium_risk" },
      categories: [{ id: "travel.air", name: "Air travel", tier1: "travel", confidence: 0.9 }],
    });
    const { fields, agreement } = compareSignals(h, l);
    const by = Object.fromEntries(fields.map((f) => [f.field, f]));
    expect(by.intent).toMatchObject({ heuristic: "research", llm: "comparison", agree: false });
    expect(by.suitability.agree).toBe(false);
    expect(by.category.agree).toBe(false);
    expect(by.tier1.agree).toBe(true);
    expect(by.keywords.heuristic).toBe("Goa, hotel, price");
    expect(by.keywords.llm).toBe("goa, beach");
    expect(by.keywords.label).toBe("Keywords (1 of 4 shared)");
    expect(agreement).toEqual({ agreed: 3, total: 6 });
  });

  it("shows (none) for empty lists", () => {
    const { fields } = compareSignals(makeSignal(), makeSignal());
    expect(fields.find((f) => f.field === "entities")).toMatchObject({ heuristic: "(none)", llm: "(none)", label: "Entities (0 of 0 shared)" });
  });
});
