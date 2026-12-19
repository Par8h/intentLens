import type { TaxonomyConfig } from "@/core/configSchemas";
import type { Sentiment } from "@/core/contracts";
import { countPhrase, round } from "@/core/text";

function hits(text: string, words: string[]): number {
  return words.reduce((sum, w) => sum + countPhrase(text, w), 0);
}

/** Lexicon balance in -1..1; smoothing keeps one stray word from swinging a page. */
export function detectSentiment(
  text: string,
  taxonomy: TaxonomyConfig,
): { sentiment: Sentiment; sentimentScore: number } {
  const { sentimentSmoothing, sentimentCutoffs } = taxonomy.heuristic;
  const pos = hits(text, taxonomy.sentimentLexicon.positive);
  const neg = hits(text, taxonomy.sentimentLexicon.negative);
  const score = round((pos - neg) / (pos + neg + sentimentSmoothing));
  const sentiment: Sentiment =
    score >= sentimentCutoffs.positive ? "positive" : score <= sentimentCutoffs.negative ? "negative" : "neutral";
  return { sentiment, sentimentScore: score };
}
