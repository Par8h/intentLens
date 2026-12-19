"use client";

import { useId, useState } from "react";
import type { DealRules } from "@/core/contracts";
import type { SimilarPage } from "@/core/featureContracts";
import { intentLabel, suitabilityLabel, suitabilityTone } from "../format";
import { Badge, Card, Meter } from "../ui/primitives";

type Props = {
  pages: { sampleId: string; title: string }[];
  similar: Record<string, SimilarPage[]>;
  minScore: number;
  rules: DealRules;
  onRules: (rules: DealRules) => void;
};

function covered(rules: DealRules, page: SimilarPage): boolean {
  return rules.categories.length === 0 || rules.categories.some((r) => r === page.topCategory.id || r === page.topCategory.tier1);
}

/** Lexical "more like this" over the sample pages, with a one-click way to widen the deal to a match. */
export function SimilarPages({ pages, similar, minScore, rules, onRules }: Props) {
  const selectId = useId();
  const [seed, setSeed] = useState(pages[0]?.sampleId ?? "");
  const matches = similar[seed] ?? [];

  return (
    <Card title="Find pages like this one">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={selectId} className="text-sm text-slate-600">Start from</label>
          <select
            id={selectId}
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            className="max-w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
          >
            {pages.map((p) => (
              <option key={p.sampleId} value={p.sampleId}>{p.title}</option>
            ))}
          </select>
        </div>

        {matches.length === 0 ? (
          <p className="text-sm text-slate-500">
            No other sample page scores {minScore} or more against this one. The eight samples cover mostly different
            subjects, so this is expected; a real inventory would have many neighbours.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {matches.map((m) => (
              <li key={m.sampleId} className="space-y-1.5 py-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{m.title}</p>
                  {covered(rules, m) ? (
                    <span className="text-xs text-slate-500">Category already in the rules</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRules({ ...rules, categories: [...rules.categories, m.topCategory.id] })}
                      className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Add {m.topCategory.name} to the rules{m.sensitive ? " (sensitive)" : ""}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-32"><Meter value={m.score} label={`Similarity to the chosen page: ${m.score}`} /></div>
                  <span className="text-xs text-slate-600">similarity {m.score.toFixed(2)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge>{m.topCategory.name}</Badge>
                  <Badge>{intentLabel[m.intent]}</Badge>
                  <Badge tone={suitabilityTone[m.suitability]}>{suitabilityLabel[m.suitability]}</Badge>
                  {m.sensitive && <Badge tone="warn" title="Brands that avoid sensitive content will not bid on this page">Sensitive topic</Badge>}
                  {m.sharedTerms.length > 0 && <span className="text-xs text-slate-500">Shared words: {m.sharedTerms.join(", ")}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">
          Similarity blends shared distinctive words (TF-IDF, cosine) with shared categories. It is a word-based vector, not
          a neural embedding, so it needs no API key. Similar does not mean safe: the deal&apos;s suitability rule still
          decides whether a page gets in.
        </p>
      </div>
    </Card>
  );
}
