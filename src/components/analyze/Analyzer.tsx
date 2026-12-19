"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AnalyzeResponseSchema, type AnalyzeRequest, type AnalyzeResponse } from "@/core/contracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { saveLastSignal } from "../lastAnalysis";
import { Card, ErrorBox, Spinner } from "../ui/primitives";
import { JsonView } from "../ui/JsonView";
import { AnalyzerInput, type SampleOption } from "./AnalyzerInput";
import { ClassifierComparison } from "./ClassifierComparison";
import { ExportRunButton, type ExportDefaults } from "./ExportRunButton";
import { SignalCard } from "./SignalCard";
import { SourceBadges } from "./SourceBadges";

type Props = { samples: SampleOption[]; allowLiveFetch: boolean; maxTextChars: number; exportDefaults: ExportDefaults };

type Pending = { req: AnalyzeRequest; n: number };

export function Analyzer({ samples, allowLiveFetch, maxTextChars, exportDefaults }: Props) {
  const params = useSearchParams();
  // Deep link from the Overview demo: /analyze?sample=goa-beach-stays
  const [pending, setPending] = useState<Pending | null>(() => {
    const linked = params.get("sample");
    return linked && samples.some((s) => s.id === linked) ? { req: { sampleId: linked }, n: 1 } : null;
  });
  // A reply remembers which request it answers, so a slow URL fetch cannot overwrite a newer sample.
  const [settled, setSettled] = useState<{ n: number; res: ApiResult<AnalyzeResponse> } | null>(null);
  const [showJson, setShowJson] = useState(false);

  const analyze = useCallback((req: AnalyzeRequest) => setPending((p) => ({ req, n: (p?.n ?? 0) + 1 })), []);

  useEffect(() => {
    if (!pending) return;
    let stale = false;
    void postJson("/api/analyze", pending.req, AnalyzeResponseSchema).then((res) => {
      if (stale) return;
      if (res.ok) saveLastSignal(res.data.signal);
      setSettled({ n: pending.n, res });
    });
    return () => {
      stale = true;
    };
  }, [pending]);

  const busy = pending !== null && settled?.n !== pending.n;
  const state = settled?.res ?? null;
  const sampleId = pending && "sampleId" in pending.req ? pending.req.sampleId : null;
  const auctionHref = sampleId ? `/auction?sample=${encodeURIComponent(sampleId)}` : "/auction?page=last";

  return (
    <div className="space-y-6">
      <AnalyzerInput
        samples={samples}
        allowLiveFetch={allowLiveFetch}
        maxTextChars={maxTextChars}
        selectedSampleId={sampleId}
        busy={busy}
        onSubmit={analyze}
      />

      <div aria-live="polite" className="space-y-4">
        {busy && <Spinner label="Analyzing the page… live pages can take up to ~10 s" />}
        {!busy && state && !state.ok && <ErrorBox title={errorTitle[state.error.code]} message={state.error.message} />}
        {!busy && !state && (
          <p className="text-sm text-slate-500">Pick a sample page above, or analyze a web address or pasted text.</p>
        )}
      </div>

      {state?.ok && (
        <div className={busy ? "opacity-50 transition-opacity" : "transition-opacity"}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <SourceBadges result={state.data} />
            <Link href={auctionHref} className="text-sm font-medium text-accent hover:underline">
              Run this page in the auction →
            </Link>
          </div>
          <SignalCard signal={state.data.signal} />
          <div className="mt-4">
            <Card
              title="Raw signal"
              aside={
                <button type="button" aria-expanded={showJson} onClick={() => setShowJson((v) => !v)} className="text-sm font-medium text-accent hover:underline">
                  {showJson ? "Hide JSON" : "Show JSON"}
                </button>
              }
            >
              {showJson ? (
                <JsonView value={state.data.signal} label="ContextSignal JSON" />
              ) : (
                <p className="text-sm text-slate-500">The ContextSignal object the auction, deals and experiment read.</p>
              )}
            </Card>
          </div>
          {!busy && pending && (
            <div className="mt-4 space-y-4">
              <ClassifierComparison request={pending.req} />
              <Card title="Export">
                <ExportRunButton signal={state.data.signal} defaults={exportDefaults} />
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
