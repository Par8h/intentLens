import type { SamplePage } from "@/core/contracts";
import type { SimilarPage } from "@/core/featureContracts";
import { buildSimilarityIndex, rankSimilar, type SimilarityConfig, type SimilarityDoc } from "@/core/similarity";
import { topCategory } from "@/core/taxonomy";
import { config as appConfig } from "@/lib/config";
import { fixturePages, samplePages, type FixturePage } from "./samples";

/** Page text plus the label's keywords and entities, so what the classifier saw counts twice. */
function docFor(page: FixturePage, sample: SamplePage | undefined): SimilarityDoc {
  const { signal } = page;
  const text = [page.title, sample?.body ?? signal.summary, signal.keywords.join(" "), signal.entities.map((e) => e.name).join(" ")].join("\n");
  return { id: page.sampleId, text, categories: signal.categories };
}

/**
 * For every sample page, the pages most like it. Fixtures and config only, so
 * the deals page computes this at build time and ships it as props.
 */
export function similarPagesBySample(
  cfg: SimilarityConfig = appConfig.deals.similarity,
  pages: FixturePage[] = fixturePages(),
  samples: SamplePage[] = samplePages,
): Record<string, SimilarPage[]> {
  const bySample = new Map(samples.map((s) => [s.id, s]));
  const byId = new Map(pages.map((p) => [p.sampleId, p]));
  const index = buildSimilarityIndex(
    pages.map((p) => docFor(p, bySample.get(p.sampleId))),
    cfg,
  );
  const out: Record<string, SimilarPage[]> = {};
  for (const page of pages) {
    out[page.sampleId] = rankSimilar(index, page.sampleId, cfg).flatMap((m) => {
      const match = byId.get(m.id);
      if (!match) return [];
      const top = topCategory(match.signal.categories);
      return [{ sampleId: m.id, title: match.title, score: m.score, sharedTerms: m.sharedTerms, topCategory: { id: top.id, name: top.name, tier1: top.tier1 }, suitability: match.signal.suitability.tier, sensitive: match.signal.sensitive.isSensitive, intent: match.signal.intent.stage }];
    });
  }
  return out;
}
