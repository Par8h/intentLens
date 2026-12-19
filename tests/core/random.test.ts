import { describe, expect, it } from "vitest";
import { mulberry32, pickWeighted } from "@/lib/random";

const take = (seed: number, n: number) => {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => rng());
};

describe("mulberry32", () => {
  it("gives the same sequence for the same seed", () => {
    expect(take(42, 50)).toEqual(take(42, 50));
  });

  it("gives different sequences for different seeds", () => {
    expect(take(42, 5)).not.toEqual(take(43, 5));
  });

  it("stays in [0, 1) and looks uniform", () => {
    const xs = take(7, 20000);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.49);
    expect(mean).toBeLessThan(0.51);
  });
});

describe("pickWeighted", () => {
  it("picks in proportion to weight and never picks zero weight", () => {
    const rng = mulberry32(1);
    const counts = { a: 0, b: 0, c: 0 };
    const items = [
      { id: "a" as const, w: 1 },
      { id: "b" as const, w: 3 },
      { id: "c" as const, w: 0 },
    ];
    for (let i = 0; i < 20000; i++) counts[pickWeighted(rng, items, (x) => x.w).id]++;
    expect(counts.c).toBe(0);
    expect(counts.b / 20000).toBeGreaterThan(0.73);
    expect(counts.b / 20000).toBeLessThan(0.77);
  });

  it("refuses empty or zero-weight lists", () => {
    const rng = mulberry32(1);
    expect(() => pickWeighted(rng, [], () => 1)).toThrow();
    expect(() => pickWeighted(rng, [1, 2], () => 0)).toThrow();
  });

  it("returns the last item if rounding leaves a remainder", () => {
    expect(pickWeighted(() => 0.9999999999999999, ["x", "y"], () => 1)).toBe("y");
  });
});
