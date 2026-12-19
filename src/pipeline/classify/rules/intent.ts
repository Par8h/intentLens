import type { TaxonomyConfig } from "@/core/configSchemas";
import { IntentStageSchema, type ContextSignal, type IntentStage } from "@/core/contracts";
import { clamp, countPhrase, round } from "@/core/text";

type CueStage = Exclude<IntentStage, "none">;
type StageScore = { stage: CueStage; raw: number; weighted: number; cues: string[] };

const STAGES: CueStage[] = IntentStageSchema.exclude(["none"]).options;

function quoteList(items: string[], max = 4): string {
  return items.slice(0, max).map((c) => `"${c}"`).join(", ");
}

/**
 * Stage with the most (weighted) cue hits. Fewer than `minIntentHits` cues in
 * total means the page shows no commercial intent: news and match reports land
 * on "none" instead of a guess. Ties go to the deeper funnel stage.
 */
export function detectIntent(title: string, body: string, taxonomy: TaxonomyConfig): ContextSignal["intent"] {
  const h = taxonomy.heuristic;
  const scores: StageScore[] = STAGES.map((stage) => {
    const cues = taxonomy.intentCues[stage] ?? [];
    let raw = 0;
    const found: string[] = [];
    for (const cue of cues) {
      const count = countPhrase(body, cue) + h.titleWeight * countPhrase(title, cue);
      if (count > 0) found.push(cue.trim());
      raw += count;
    }
    return { stage, raw, weighted: raw * (h.intentStageWeights[stage] ?? 1), cues: found };
  });

  const totalRaw = scores.reduce((sum, s) => sum + s.raw, 0);
  if (totalRaw < h.minIntentHits) {
    return {
      stage: "none",
      // Confidence in "none" falls as near-miss cues pile up.
      confidence: round(clamp(h.noIntentConfidenceAtZero - h.noIntentConfidenceDrop * (totalRaw / h.minIntentHits), 0, 1)),
      rationale:
        totalRaw === 0
          ? "No research, comparison or buying cues found."
          : `Too few intent cues to call a stage (${totalRaw} found, ${h.minIntentHits} needed).`,
    };
  }

  const totalWeighted = scores.reduce((sum, s) => sum + s.weighted, 0);
  const best = [...scores].sort((a, b) => b.weighted - a.weighted || STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage))[0];
  const share = best.weighted / totalWeighted;
  const strength = Math.min(1, best.raw / h.intentSaturationHits);
  return {
    stage: best.stage,
    confidence: round(clamp(h.shareWeight * share + (1 - h.shareWeight) * strength, 0, 1)),
    rationale: `Strongest cues are ${best.stage.replace("_", " ")}: ${quoteList(best.cues)} (${best.raw} of ${totalRaw} cue hits).`,
  };
}
