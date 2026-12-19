import { SamplePageSchema, type ContextSignal, type SamplePage } from "@/core/contracts";
import { normalizeUrl } from "@/core/url";
import { parseFixture } from "./classify/fixture";
import { rawFixtures, rawSamplePages } from "./generated/registry";

// Data is bundled through a generated module of static imports rather than read
// from disk at runtime, so a serverless bundle can never miss the files (D-012).
// Validated at module load: a bad sample page fails the build.
export const samplePages: SamplePage[] = rawSamplePages.map((raw) => {
  const parsed = SamplePageSchema.safeParse(raw);
  if (!parsed.success) {
    const id = (raw as { id?: unknown })?.id ?? "unknown";
    throw new Error(`Invalid sample page "${String(id)}": ${parsed.error.message}`);
  }
  return parsed.data;
});

export function getSample(id: string): SamplePage | undefined {
  return samplePages.find((s) => s.id === id);
}

/** The sample whose illustrative URL normalises to this one, so pasting it serves the fixture. */
export function sampleForUrl(normalizedUrl: string): SamplePage | undefined {
  return samplePages.find((s) => normalizeUrl(s.url) === normalizedUrl);
}

export function fixtureFor(sampleId: string): ContextSignal | null {
  return parseFixture(rawFixtures[sampleId]);
}

/** What analyzePage needs from the sample store; injectable for tests. */
export type SampleSource = {
  getSample: (id: string) => SamplePage | undefined;
  sampleForUrl: (normalizedUrl: string) => SamplePage | undefined;
  fixtureFor: (id: string) => ContextSignal | null;
};

export const bundledSamples: SampleSource = { getSample, sampleForUrl, fixtureFor };

export type FixturePage = { sampleId: string; title: string; signal: ContextSignal; simulatedDailyImpressions: number };

/**
 * Every sample with its committed fixture. Deals and the experiment read only
 * these, never the per-instance cache, so the same input gives the same output
 * on any server instance and after a reload.
 */
export function fixturePages(source: Pick<SampleSource, "fixtureFor"> = bundledSamples, pages = samplePages): FixturePage[] {
  return pages.flatMap((s) => {
    const signal = source.fixtureFor(s.id);
    return signal ? [{ sampleId: s.id, title: s.title, signal, simulatedDailyImpressions: s.simulatedDailyImpressions }] : [];
  });
}
