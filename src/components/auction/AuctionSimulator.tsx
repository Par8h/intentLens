"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuctionResponseSchema, type AuctionMode, type AuctionResponse, type ContextSignal } from "@/core/contracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { money, moneyDelta } from "../format";
import { useLastSignal } from "../lastAnalysis";
import { ErrorBox, Spinner } from "../ui/primitives";
import { AuctionControls, type PageChoice } from "./AuctionControls";
import { AuctionRun, SignalNote } from "./AuctionRun";
import { modeLabel, WinnerCard } from "./WinnerCard";

type Props = { samples: { id: string; title: string }[]; geos: string[]; defaultGeo: string; defaultSampleId: string };

type Runs = Partial<Record<AuctionMode, ApiResult<AuctionResponse>>>;

function pageBody(page: PageChoice, last: ContextSignal | null) {
  if (page.kind === "sample") return { sampleId: page.id };
  if (page.kind === "url") return { url: page.url };
  return last ? { signal: last } : null;
}

function CompareSummary({ contextual, control }: { contextual: AuctionResponse; control: AuctionResponse }) {
  const delta = moneyDelta(contextual.result.clearingPriceCpm, control.result.clearingPriceCpm);
  const sameWinner = contextual.result.winner?.campaignId === control.result.winner?.campaignId;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 md:grid-cols-2">
        <WinnerCard data={contextual} />
        <WinnerCard data={control} />
      </div>
      <p className="text-sm text-slate-700">
        {sameWinner
          ? "Same winner in both modes. "
          : contextual.signalFrom === "domain_fallback"
            ? "Even the vague fallback signal changes the winner. "
            : "Page context changes the winner. "}
        Clearing price {money(contextual.result.clearingPriceCpm)} with context vs {money(control.result.clearingPriceCpm)} without
        {delta && ` (${delta} CPM)`}.
      </p>
    </div>
  );
}

export function AuctionSimulator({ samples, geos, defaultGeo, defaultSampleId }: Props) {
  const params = useSearchParams();
  const last = useLastSignal();
  const [page, setPage] = useState<PageChoice>(() => {
    const linked = params.get("sample");
    if (linked && samples.some((s) => s.id === linked)) return { kind: "sample", id: linked };
    if (params.get("page") === "last") return { kind: "last" };
    return { kind: "sample", id: defaultSampleId };
  });
  const [geo, setGeo] = useState(defaultGeo);
  const [mode, setMode] = useState<AuctionMode>("contextual");
  const [compare, setCompare] = useState(true);
  const [detail, setDetail] = useState<AuctionMode>("contextual");
  // Results remember which request they answer, so "busy" is derived, not stored.
  const [settled, setSettled] = useState<{ key: string; runs: Runs } | null>(null);

  const body = pageBody(page, page.kind === "last" ? last : null);
  const modes: AuctionMode[] = compare ? ["contextual", "control"] : [mode];
  const key = body ? JSON.stringify({ body, geo, modes }) : null;

  useEffect(() => {
    if (!key) return;
    const { body: b, geo: g, modes: ms } = JSON.parse(key) as { body: object; geo: string; modes: AuctionMode[] };
    let stale = false;
    void Promise.all(ms.map((m) => postJson("/api/auction", { ...b, mode: m, geo: g }, AuctionResponseSchema))).then((results) => {
      if (!stale) setSettled({ key, runs: Object.fromEntries(ms.map((m, i) => [m, results[i]])) });
    });
    return () => {
      stale = true;
    };
  }, [key]);

  const busy = key !== null && settled?.key !== key;
  const runs: Runs = settled?.runs ?? {};
  const shown: AuctionMode = compare ? detail : mode;
  const failed = Object.values(runs).find((r) => r && !r.ok);
  const ctx = runs.contextual?.ok ? runs.contextual.data : null;
  const ctl = runs.control?.ok ? runs.control.data : null;
  const shownRun = runs[shown];
  const current = shownRun?.ok ? shownRun.data : null;

  return (
    <div className="space-y-6">
      <AuctionControls
        samples={samples}
        geos={geos}
        lastTitle={last ? last.title || last.domain : null}
        page={page}
        geo={geo}
        mode={mode}
        compare={compare}
        busy={busy}
        onPage={setPage}
        onGeo={setGeo}
        onMode={setMode}
        onCompare={setCompare}
      />

      <div aria-live="polite">
        {busy && <Spinner label="Running the auction…" />}
        {!busy && failed && !failed.ok && <ErrorBox title={errorTitle[failed.error.code]} message={failed.error.message} />}
        {page.kind === "last" && !last && (
          <p className="text-sm text-slate-600">
            No analyzed page in this browser session yet. Analyze one on the <Link href="/analyze" className="text-accent underline">analyzer</Link>, or pick a sample.
          </p>
        )}
      </div>

      <div className={busy ? "space-y-6 opacity-50 transition-opacity" : "space-y-6 transition-opacity"}>
        {current && <SignalNote data={current} />}
        {compare && ctx && ctl && <CompareSummary contextual={ctx} control={ctl} />}
        {!compare && current && <WinnerCard data={current} />}

        {compare && ctx && ctl && (
          <div role="tablist" aria-label="Auction detail" className="flex gap-1 border-b border-slate-200">
            {(["contextual", "control"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={detail === m}
                onClick={() => setDetail(m)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${detail === m ? "border-accent font-medium text-accent" : "border-transparent text-slate-600 hover:text-slate-900"}`}
              >
                {modeLabel[m]} details
              </button>
            ))}
          </div>
        )}
        {current && <AuctionRun data={current} />}
      </div>
    </div>
  );
}
