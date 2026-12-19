import type { DealsConfig } from "./configSchemas";
import type { SignalCategory } from "./contracts";
import { round } from "./text";

// "Find pages like this one" without an API key: a TF-IDF term vector blended
// with a category vector, compared by cosine. Lexical, not a neural embedding
// (D-020); an embedding model could replace `termVector` behind the same shape.

export type SimilarityConfig = DealsConfig["similarity"];
export type SimilarityDoc = { id: string; text: string; categories: SignalCategory[] };
export type SimilarityMatch = { id: string; score: number; sharedTerms: string[] };

type Vector = Map<string, number>;
export type SimilarityIndex = { terms: Map<string, Vector>; categories: Map<string, Vector> };

export type TokenRules = { minTermLength: number; stopwords: ReadonlySet<string> };

export function tokenize(text: string, rules: TokenRules): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= rules.minTermLength && !/^\d+$/.test(t) && !rules.stopwords.has(t));
}

export function cosine(a: Vector, b: Vector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    const w = b.get(k);
    if (w !== undefined) dot += v * w;
  }
  for (const v of b.values()) nb += v * v;
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

function termCounts(text: string, rules: TokenRules): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tokenize(text, rules)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

/** Category ids and their tier1s, weighted by confidence, so "travel.hotels" and "travel.flights" still overlap. */
function categoryVector(categories: SignalCategory[]): Vector {
  const v: Vector = new Map();
  for (const c of categories) {
    v.set(c.id, (v.get(c.id) ?? 0) + c.confidence);
    const tier = `tier1:${c.tier1}`;
    v.set(tier, (v.get(tier) ?? 0) + c.confidence);
  }
  return v;
}

/**
 * Sublinear TF times IDF = ln(N / df). A word on every page gets weight 0, so
 * words found everywhere drop out; the config stopword list catches common
 * filler that happens to appear on only some pages.
 */
export function buildSimilarityIndex(docs: SimilarityDoc[], cfg: Pick<SimilarityConfig, "minTermLength" | "stopwords">): SimilarityIndex {
  const rules: TokenRules = { minTermLength: cfg.minTermLength, stopwords: new Set(cfg.stopwords.map((w) => w.toLowerCase())) };
  const counts = docs.map((d) => termCounts(d.text, rules));
  const df = new Map<string, number>();
  for (const c of counts) for (const t of c.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = docs.length;
  const terms = new Map<string, Vector>();
  const categories = new Map<string, Vector>();
  docs.forEach((d, i) => {
    const v: Vector = new Map();
    for (const [t, tf] of counts[i]) {
      const w = (1 + Math.log(tf)) * Math.log(n / (df.get(t) ?? n));
      if (w > 0) v.set(t, w);
    }
    terms.set(d.id, v);
    categories.set(d.id, categoryVector(d.categories));
  });
  return { terms, categories };
}

function sharedTerms(a: Vector, b: Vector, limit: number): string[] {
  return [...a]
    .flatMap(([t, w]) => (b.has(t) ? [{ t, s: w * (b.get(t) ?? 0) }] : []))
    .sort((x, y) => y.s - x.s || x.t.localeCompare(y.t))
    .slice(0, limit)
    .map((x) => x.t);
}

/** Other pages ranked by blended similarity to `seedId`; empty when the seed is unknown. */
export function rankSimilar(index: SimilarityIndex, seedId: string, cfg: SimilarityConfig): SimilarityMatch[] {
  const seedTerms = index.terms.get(seedId);
  const seedCats = index.categories.get(seedId);
  if (!seedTerms || !seedCats) return [];
  const total = cfg.textWeight + cfg.categoryWeight;
  const matches: SimilarityMatch[] = [];
  for (const [id, terms] of index.terms) {
    if (id === seedId) continue;
    const text = cosine(seedTerms, terms);
    const cats = cosine(seedCats, index.categories.get(id) ?? new Map());
    const score = round((cfg.textWeight * text + cfg.categoryWeight * cats) / total, 3);
    if (score >= cfg.minScore) matches.push({ id, score, sharedTerms: sharedTerms(seedTerms, terms, cfg.sharedTermsShown) });
  }
  return matches.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, cfg.maxResults);
}
