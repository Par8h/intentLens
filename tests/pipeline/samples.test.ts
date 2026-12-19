import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyHeuristic } from "@/pipeline/classify/heuristic";
import { withoutRunFields } from "@/pipeline/classify/fixture";
import { sampleToInput } from "@/pipeline/sampleInput";
import { fixtureFor, getSample, samplePages } from "@/pipeline/samples";
import { ctx } from "./helpers";

const root = process.cwd();
const sampleFiles = fs
  .readdirSync(path.join(root, "data/sample-pages"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();

describe("bundled sample pages", () => {
  it("registry lists exactly the files in data/sample-pages (run `npm run fixtures` if not)", () => {
    expect(samplePages.map((s) => s.id).sort()).toEqual(sampleFiles);
  });

  it("validates every sample page and finds one by id", () => {
    expect(samplePages).toHaveLength(8);
    expect(getSample("goa-beach-stays")?.section).toBe("travel");
    expect(getSample("no-such-page")).toBeUndefined();
  });

  it("has a valid fixture for every sample, served as source fixture", () => {
    for (const sample of samplePages) {
      const fixture = fixtureFor(sample.id);
      expect(fixture, sample.id).not.toBeNull();
      expect(fixture?.source).toBe("fixture");
      expect(fixture?.model).toBeTruthy();
    }
  });

  it("heuristic fixtures match the current heuristic (stale after a taxonomy change: run `npm run fixtures`)", () => {
    for (const sample of samplePages) {
      const fixture = fixtureFor(sample.id);
      if (fixture?.model !== "heuristic") continue; // LLM-made fixtures are checked by their own run
      const fresh = classifyHeuristic(sampleToInput(sample), ctx());
      const expected = withoutRunFields({ ...fresh, source: "fixture", model: "heuristic" });
      expect(withoutRunFields(fixture), sample.id).toEqual(expected);
    }
  });
});
