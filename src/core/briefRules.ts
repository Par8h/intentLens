import type { DealsConfig, TaxonomyConfig } from "./configSchemas";
import type { DealRules, IntentStage, SuitabilityTier } from "./contracts";
import { canonicalRules } from "./deals";
import { compareSuitability } from "./taxonomy";
import { containsPhrase, countPhrase, escapeRegExp, normalizeText } from "./text";

export type BriefParse = { rules: DealRules; notes: string[]; recognised: boolean };

type Clause = { text: string; negated: boolean };

const wordAlt = (words: string[]) => words.map((w) => escapeRegExp(normalizeText(w))).join("|");

/**
 * Splits at punctuation and before each negation cue, so "goa hotels, nothing
 * near news" gives a positive clause and a negated one. Negated clauses never
 * add targeting; they can only make suitability stricter.
 */
export function splitClauses(brief: string, negationCues: string[]): Clause[] {
  const cues = wordAlt(negationCues);
  const parts = normalizeText(brief).split(new RegExp(`[,;.!?\\n]|(?=(?<![a-z0-9])(?:${cues})(?![a-z0-9]))`));
  const startsNegated = new RegExp(`^(?:${cues})(?![a-z0-9])`);
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => ({ text, negated: startsNegated.test(text) }));
}

const firstHit = (text: string, phrases: string[]) => phrases.find((p) => containsPhrase(text, normalizeText(p)));

/** Blanks whole-word matches of `phrases`, so "news is fine" cannot also target news. */
function removePhrases(text: string, phrases: string[]): string {
  const alt = wordAlt([...phrases].sort((a, b) => b.length - a.length));
  return text.replace(new RegExp(`(?<![a-z0-9])(?:${alt})(?![a-z0-9])`, "g"), " ");
}

function pickCategories(text: string, taxonomy: TaxonomyConfig, brief: DealsConfig["brief"], notes: string[]): string[] {
  const ignore = new Set(brief.ignoreKeywords.map(normalizeText));
  const scored = taxonomy.categories
    .map((c) => {
      const hits = c.keywords.filter((k) => !ignore.has(normalizeText(k)) && countPhrase(text, normalizeText(k)) > 0);
      return { id: c.id, tier1: c.tier1, hits };
    })
    .filter((s) => s.hits.length > 0)
    .sort((a, b) => b.hits.length - a.hits.length || a.id.localeCompare(b.id));
  scored.forEach((s) => notes.push(`Category ${s.id}: ${s.hits.join(", ")}`));

  // A named sub-category is more precise than the whole tier1, so the alias only fills gaps.
  const tier1s = Object.entries(brief.tier1Aliases).flatMap(([tier1, aliases]) => {
    const hit = firstHit(text, aliases);
    if (!hit || scored.some((s) => s.tier1 === tier1)) return [];
    notes.push(`Category ${tier1} (all of it): "${hit}"`);
    return [tier1];
  });

  const all = [...scored.map((s) => s.id), ...tier1s];
  if (all.length > brief.maxCategories) {
    notes.push(`Kept the ${brief.maxCategories} strongest categories of ${all.length}`);
  }
  return all.slice(0, brief.maxCategories);
}

function pickIntents(text: string, brief: DealsConfig["brief"], notes: string[]): IntentStage[] {
  const stages = new Set<IntentStage>();
  for (const group of brief.intentPhrases) {
    const hit = firstHit(text, group.phrases);
    if (!hit) continue;
    group.stages.forEach((s) => stages.add(s));
    notes.push(`Intent ${group.stages.join(" + ")}: "${hit}"`);
  }
  return [...stages];
}

function pickSuitability(text: string, brief: DealsConfig["brief"], notes: string[]): { tier: SuitabilityTier; stated: boolean } {
  const matched = brief.suitabilityPhrases.flatMap((g) => {
    const hit = firstHit(text, g.phrases);
    return hit ? [{ tier: g.tier, hit }] : [];
  });
  if (matched.length === 0) {
    notes.push(`Suitability up to ${brief.defaultMaxSuitability}: no risk preference stated, so the cautious default`);
    return { tier: brief.defaultMaxSuitability, stated: false };
  }
  // Two stated preferences that disagree resolve to the safer one.
  const strictest = [...matched].sort((a, b) => compareSuitability(a.tier, b.tier))[0];
  notes.push(`Suitability up to ${strictest.tier}: "${strictest.hit}"`);
  return { tier: strictest.tier, stated: true };
}

function pickGeo(text: string, brief: DealsConfig["brief"], notes: string[]): string[] {
  return Object.entries(brief.geoNames).flatMap(([code, names]) => {
    const hit = firstHit(text, names);
    if (!hit) return [];
    notes.push(`Country ${code}: "${hit}"`);
    return [code];
  });
}

/**
 * The built-in brief parser: plain language -> deal rules, with one note per
 * choice. Every word list is config (deals.json `brief`, taxonomy keywords),
 * so tuning it never touches this file.
 */
export function parseBrief(brief: string, taxonomy: TaxonomyConfig, deals: DealsConfig): BriefParse {
  const cfg = deals.brief;
  const clauses = splitClauses(brief, cfg.negationCues);
  const riskPhrases = cfg.suitabilityPhrases.flatMap((g) => g.phrases);
  const positive = removePhrases(clauses.filter((c) => !c.negated).map((c) => c.text).join(" | "), riskPhrases);
  const everything = clauses.map((c) => c.text).join(" | ");
  const notes: string[] = [];

  const categories = pickCategories(positive, taxonomy, cfg, notes);
  const intentStages = pickIntents(positive, cfg, notes);
  const geo = pickGeo(positive, cfg, notes);
  const suitability = pickSuitability(everything, cfg, notes);
  clauses.filter((c) => c.negated).forEach((c) => notes.push(`Not used for targeting (negated): "${c.text}"`));

  const recognised = categories.length + intentStages.length + geo.length > 0 || suitability.stated;
  if (!recognised) notes.push("No category, intent, country or risk preference recognised");
  const rules = canonicalRules({ categories, intentStages, maxSuitability: suitability.tier, geo });
  return { rules, notes, recognised };
}
