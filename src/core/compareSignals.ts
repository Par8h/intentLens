import type { ContextSignal } from "./contracts";
import type { FieldComparison } from "./featureContracts";
import { topCategory } from "./taxonomy";

const yesNo = (b: boolean) => (b ? "yes" : "no");
const list = (items: string[]) => (items.length === 0 ? "(none)" : items.join(", "));

function scalar(field: string, label: string, heuristic: string, llm: string): FieldComparison {
  return { field, label, heuristic, llm, agree: heuristic === llm };
}

/** Lists compare by overlap (case-insensitive); shared items come first so the eye finds them. */
function overlap(field: string, label: string, a: string[], b: string[]): FieldComparison {
  const inB = new Set(b.map((x) => x.toLowerCase()));
  const shared = a.filter((x) => inB.has(x.toLowerCase()));
  const sharedSet = new Set(shared.map((x) => x.toLowerCase()));
  const order = (xs: string[]) => [...xs.filter((x) => sharedSet.has(x.toLowerCase())), ...xs.filter((x) => !sharedSet.has(x.toLowerCase()))];
  const union = new Set([...a, ...b].map((x) => x.toLowerCase())).size;
  return {
    field,
    label: `${label} (${shared.length} of ${union} shared)`,
    heuristic: list(order(a)),
    llm: list(order(b)),
    agree: null,
  };
}

export type SignalComparison = { fields: FieldComparison[]; agreement: { agreed: number; total: number } };

/**
 * Field-by-field view of two labels for the same page. Only single-valued
 * fields count towards agreement; keyword and entity lists show overlap.
 */
export function compareSignals(heuristic: ContextSignal, llm: ContextSignal): SignalComparison {
  const ha = topCategory(heuristic.categories);
  const la = topCategory(llm.categories);
  const fields: FieldComparison[] = [
    scalar("category", "Top category", ha.name, la.name),
    scalar("tier1", "Top-level category", ha.tier1, la.tier1),
    scalar("intent", "Intent stage", heuristic.intent.stage, llm.intent.stage),
    scalar("suitability", "Brand suitability", heuristic.suitability.tier, llm.suitability.tier),
    scalar("sentiment", "Tone", heuristic.sentiment, llm.sentiment),
    scalar("sensitive", "Sensitive topic", yesNo(heuristic.sensitive.isSensitive), yesNo(llm.sensitive.isSensitive)),
    overlap("keywords", "Keywords", heuristic.keywords, llm.keywords),
    overlap(
      "entities",
      "Entities",
      heuristic.entities.map((e) => e.name),
      llm.entities.map((e) => e.name),
    ),
  ];
  const scored = fields.filter((f) => f.agree !== null);
  return { fields, agreement: { agreed: scored.filter((f) => f.agree).length, total: scored.length } };
}
