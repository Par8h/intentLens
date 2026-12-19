import type { TaxonomyConfig } from "@/core/configSchemas";
import type { ContextSignal } from "@/core/contracts";
import { clamp, round } from "@/core/text";

const LIST_LINE = /^\s*(?:[-*\u2022]|\d+[.)])\s+/m;
// "Best camera: ..." or "How we compared: ..." at a paragraph start reads as a section label.
const LABEL_LEAD = /^[A-Z][^.:!?\n]{2,40}:\s/;

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

function paragraphsOf(body: string): string[] {
  return body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

function looksLikeHeading(paragraph: string): boolean {
  return !paragraph.includes("\n") && countWords(paragraph) <= 8 && !/[.!?:]$/.test(paragraph);
}

/** Editorial quality from length and structure only; no judgement of the writing itself. */
export function assessQuality(body: string, taxonomy: TaxonomyConfig): ContextSignal["quality"] {
  const r = taxonomy.qualityRules;
  const words = countWords(body);
  const paragraphs = paragraphsOf(body);
  const labelled = paragraphs.filter((p) => LABEL_LEAD.test(p)).length;
  const hasHeadings = paragraphs.some(looksLikeHeading) || labelled >= 2;
  const hasList = LIST_LINE.test(body);

  let score = r.baseScore + r.lengthPoints * Math.min(1, words / r.minWordsForFull);
  const signals = [`${words} words`, `${paragraphs.length} paragraphs`];
  if (hasHeadings) {
    score += r.headingBonus;
    signals.push("section headings or labels");
  }
  if (hasList) {
    score += r.listBonus;
    signals.push("list formatting");
  }
  if (words < r.minWordsForFull / 2) {
    score -= r.shortPenalty;
    signals.push(`short: under ${Math.ceil(r.minWordsForFull / 2)} words`);
  }
  return { score: round(clamp(score, 0, 100), 0), signals };
}
