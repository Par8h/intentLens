import type { TaxonomyConfig } from "@/core/configSchemas";
import type { ContextSignal } from "@/core/contracts";
import { normalizeText } from "@/core/text";
import type { CategoryScore } from "./categories";

type Entity = ContextSignal["entities"][number];

/** First sentence of the body, cut at `summaryMaxChars` on a word boundary. */
export function summarize(body: string, taxonomy: TaxonomyConfig): string {
  const max = taxonomy.heuristic.summaryMaxChars;
  const flat = body.replace(/\s+/g, " ").trim();
  const sentence = flat.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? flat;
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).trimEnd()}...`;
}

/**
 * Taxonomy keywords of the chosen categories (strongest first), then frequent
 * content words. These feed campaign keyword matching, so they stay lowercase.
 */
export function extractKeywords(
  text: string,
  scores: CategoryScore[],
  categoryIds: string[],
  taxonomy: TaxonomyConfig,
): string[] {
  const h = taxonomy.heuristic;
  const stop = new Set(h.stopwords);
  const out: string[] = [];
  const add = (k: string) => {
    if (out.length < h.maxKeywords && !out.includes(k)) out.push(k);
  };

  const hits = scores
    .filter((s) => categoryIds.includes(s.category.id))
    .flatMap((s) => s.hits.map((hit) => ({ ...hit, score: s.score })))
    .sort((a, b) => b.score - a.score || b.count - a.count || a.keyword.localeCompare(b.keyword));
  hits.forEach((hit) => add(hit.keyword));

  const freq = new Map<string, number>();
  for (const word of normalizeText(text).match(/[a-z][a-z-]{2,}/g) ?? []) {
    if (!stop.has(word)) freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  [...freq]
    .filter(([, n]) => n >= 2)
    .sort(([a, an], [b, bn]) => bn - an || a.localeCompare(b))
    .forEach(([word]) => add(word));
  return out;
}

// Look-behind stops "Ah" in "mAh"; two letters after the capital drop units such as "Hz".
const CAPITALISED = /(?<![A-Za-z])[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]+)*/g;

/**
 * Capitalised phrases that do not start a sentence. A phrase after a place
 * preposition ("in Hyderabad", "near Agonda") is typed as a place; the rest
 * stay "other" because a keyword heuristic cannot tell brands from people.
 */
export function extractEntities(body: string, taxonomy: TaxonomyConfig): Entity[] {
  const h = taxonomy.heuristic;
  const stop = new Set(h.stopwords);
  const preps = new Set(h.placePrepositions);
  const found = new Map<string, { entity: Entity; count: number; first: number }>();

  for (const match of body.matchAll(CAPITALISED)) {
    const start = match.index ?? 0;
    // A short look-behind window keeps this linear on long pasted text.
    const before = body.slice(Math.max(0, start - 40), start);
    // Sentence-initial capitals are grammar, not names.
    if (/[.!?:"\u201c]\s*$/.test(before) || (start === before.length && before.trim() === "")) continue;
    const name = match[0];
    if (stop.has(name.toLowerCase())) continue;
    const prevWord = before.match(/([A-Za-z]+)\s+$/)?.[1]?.toLowerCase() ?? "";
    const type: Entity["type"] = preps.has(prevWord) ? "place" : "other";
    const existing = found.get(name);
    if (existing) {
      existing.count += 1;
      if (type === "place") existing.entity.type = "place";
    } else {
      found.set(name, { entity: { name, type }, count: 1, first: start });
    }
  }
  return [...found.values()]
    .sort((a, b) => b.count - a.count || a.first - b.first)
    .slice(0, h.maxEntities)
    .map((f) => f.entity);
}
