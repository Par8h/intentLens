"use client";

import { useEffect, useState } from "react";
import { DealResponseSchema, type DealResponse, type DealRules } from "@/core/contracts";
import type { SimilarPage } from "@/core/featureContracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { ErrorBox, Spinner } from "../ui/primitives";
import { BriefInput } from "./BriefInput";
import { DealResult } from "./DealResult";
import { DealRulesForm } from "./DealRulesForm";
import { SimilarPages } from "./SimilarPages";
import type { CategoryGroup, GeoOption } from "./types";

type Props = {
  groups: CategoryGroup[];
  geos: GeoOption[];
  seedRules: DealRules;
  seedName: string;
  pages: { sampleId: string; title: string }[];
  similar: Record<string, SimilarPage[]>;
  minSimilarity: number;
  briefMaxChars: number;
};

// Typing a name should not send a request per keystroke.
const DEBOUNCE_MS = 250;

export function DealBuilder({ groups, geos, seedRules, seedName, pages, similar, minSimilarity, briefMaxChars }: Props) {
  const [rules, setRules] = useState<DealRules>(seedRules);
  const [name, setName] = useState(seedName);
  // Results remember which request they answer, so "busy" is derived, not stored.
  const [settled, setSettled] = useState<{ key: string; result: ApiResult<DealResponse> } | null>(null);

  const key = JSON.stringify({ rules, name: name.trim() || undefined });

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      void postJson("/api/deals", JSON.parse(key), DealResponseSchema).then((result) => {
        if (!stale) setSettled({ key, result });
      });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key]);

  const busy = settled?.key !== key;
  const result = settled?.result;

  return (
    <div className="space-y-6">
      <BriefInput
        maxChars={briefMaxChars}
        onRules={(r) => {
          // A brief that only states risk ("news is fine") changes the limit, not the targeting.
          if (r.categories.length + r.intentStages.length + r.geo.length === 0) {
            setRules((prev) => ({ ...prev, maxSuitability: r.maxSuitability }));
            return;
          }
          setRules(r);
          // The seed deal's name would now describe different rules; blank names come from the rules.
          setName("");
        }}
      />
      <DealRulesForm
        groups={groups}
        geos={geos}
        rules={rules}
        name={name}
        onRules={setRules}
        onName={setName}
        onReset={() => {
          setRules(seedRules);
          setName(seedName);
        }}
      />
      <div aria-live="polite">
        {busy && !result && <Spinner label="Building the deal…" />}
        {result && !result.ok && <ErrorBox title={errorTitle[result.error.code]} message={result.error.message} />}
      </div>
      {result?.ok && (
        <div className={busy ? "opacity-50 transition-opacity" : "transition-opacity"}>
          <DealResult data={result.data} />
        </div>
      )}
      <SimilarPages pages={pages} similar={similar} minScore={minSimilarity} rules={rules} onRules={setRules} />
    </div>
  );
}
