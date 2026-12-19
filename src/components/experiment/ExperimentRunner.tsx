"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ExperimentResultSchema, type ExperimentResult } from "@/core/contracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { count } from "../format";
import { Card, ErrorBox, SimulatedTag, Spinner } from "../ui/primitives";
import { conversionNote } from "./bars";
import { LiftChart } from "./LiftChart";
import { MetricCards } from "./MetricCards";
import { readRunParams, runParamsProblem, type RunLimits } from "./params";

const inputClass = "w-40 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";

export function ExperimentRunner({ limits }: { limits: RunLimits }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // The URL is the source of truth for the run, so a reload shows the same numbers.
  const run = readRunParams((k) => params.get(k), limits);
  const [nText, setNText] = useState(String(run.impressions));
  const [seedText, setSeedText] = useState(String(run.seed));
  const [problem, setProblem] = useState<string | null>(null);
  const [settled, setSettled] = useState<{ key: string; result: ApiResult<ExperimentResult> } | null>(null);

  const key = JSON.stringify(run);

  useEffect(() => {
    let stale = false;
    void postJson("/api/experiment", JSON.parse(key), ExperimentResultSchema).then((result) => {
      if (!stale) setSettled({ key, result });
    });
    return () => {
      stale = true;
    };
  }, [key]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const issue = runParamsProblem(nText, seedText, limits);
    setProblem(issue);
    if (!issue) router.replace(`${pathname}?n=${Number(nText)}&seed=${Number(seedText)}`, { scroll: false });
  };

  const busy = settled?.key !== key;
  const result = settled?.result;

  return (
    <div className="space-y-6">
      <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="exp-n" className="text-sm text-slate-600">Impressions (N)</label>
          <input id="exp-n" inputMode="numeric" value={nText} onChange={(e) => setNText(e.target.value)} className={inputClass} aria-describedby="exp-problem" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="exp-seed" className="text-sm text-slate-600">Seed</label>
          <input id="exp-seed" inputMode="numeric" value={seedText} onChange={(e) => setSeedText(e.target.value)} className={inputClass} aria-describedby="exp-problem" />
        </div>
        <button type="submit" disabled={busy} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
          Run simulation
        </button>
        <p className="w-full text-xs text-slate-500">
          Same seed, same numbers. Try another seed to see how much the result moves by chance at this N.
        </p>
        {problem && <p id="exp-problem" role="alert" className="w-full text-sm text-red-700">{problem}</p>}
      </form>

      <div aria-live="polite">
        {busy && <Spinner label="Simulating impressions…" />}
        {result && !result.ok && <ErrorBox title={errorTitle[result.error.code]} message={result.error.message} />}
      </div>

      {result?.ok && (
        <div className={busy ? "space-y-6 opacity-50 transition-opacity" : "space-y-6 transition-opacity"}>
          <Card title="Verdict" aside={<SimulatedTag />}>
            <p className="text-sm leading-6 text-slate-800">{result.data.verdict}</p>
            <p className="mt-2 text-xs text-slate-500">
              Seed {result.data.seed}, {count(result.data.impressions)} impressions split between contextual (treatment) and control.
            </p>
            <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{conversionNote(result.data)}</p>
          </Card>
          <Card title="Contextual vs control" aside={<SimulatedTag />}>
            <LiftChart result={result.data} />
            <p className="mt-2 text-xs text-slate-500">Whiskers show 95% confidence intervals (Wilson). eCPM has no interval in this model.</p>
          </Card>
          <MetricCards result={result.data} />
        </div>
      )}
    </div>
  );
}
