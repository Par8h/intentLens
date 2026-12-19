import { describe, expect, it } from "vitest";
import { money, moneyDelta, ms, pct } from "@/components/format";
import { jsonLines } from "@/components/jsonLines";

describe("format helpers", () => {
  it("formats money, percentages and durations", () => {
    expect(money(4.77)).toBe("$4.77");
    expect(money(null)).toBe("n/a");
    expect(pct(0.824)).toBe("82%");
    expect(ms(12)).toBe("12 ms");
    expect(ms(2340)).toBe("2.3 s");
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
