"use client";

import { useState } from "react";
import type { DealRules } from "@/core/contracts";
import { BriefResponseSchema, type BriefResponse } from "@/core/featureContracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { Badge, ErrorBox } from "../ui/primitives";

type Props = { maxChars: number; onRules: (rules: DealRules) => void };

const EXAMPLES = [
  "Readers in India comparing Goa hotels or flights, ready to book, nothing near news",
  "People researching index funds and credit cards, brand safe",
  "UK and UAE readers shortlisting electric SUVs, news is fine",
];

export function BriefInput({ maxChars, onRules }: Props) {
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ApiResult<BriefResponse> | null>(null);

  async function submit(text: string) {
    setBusy(true);
    const res = await postJson("/api/brief", { brief: text }, BriefResponseSchema);
    setBusy(false);
    setResult(res);
    // Rules the parser could not ground in the brief would wipe the trader's form for nothing.
    if (res.ok && res.data.recognised) onRules(res.data.rules);
  }

  const data = result?.ok ? result.data : null;
  return (
    <form
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (brief.trim()) void submit(brief);
      }}
    >
      <div className="space-y-1">
        <label htmlFor="deal-brief" className="text-sm font-semibold text-slate-800">Describe the audience</label>
        <p className="text-xs text-slate-500">
          Say who you want to reach in plain words. The rules below are filled in for you to check and adjust.
        </p>
      </div>
      <textarea
        id="deal-brief"
        rows={2}
        maxLength={maxChars}
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        placeholder={EXAMPLES[0]}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={busy || brief.trim() === ""}
          className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Reading…" : "Turn into rules"}
        </button>
        <span className="text-xs text-slate-500">Try:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            disabled={busy}
            onClick={() => {
              setBrief(ex);
              void submit(ex);
            }}
            className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {ex.length > 42 ? `${ex.slice(0, 40)}…` : ex}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="space-y-2">
        {result && !result.ok && <ErrorBox title={errorTitle[result.error.code]} message={result.error.message} />}
        {data && <BriefOutcome data={data} />}
      </div>
    </form>
  );
}

function BriefOutcome({ data }: { data: BriefResponse }) {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={data.source === "llm" ? "accent" : "neutral"}>Read by: {data.source === "llm" ? "AI" : "built-in parser"}</Badge>
        {data.model && <Badge>Model: {data.model}</Badge>}
        {!data.recognised && <Badge tone="warn">Rules unchanged</Badge>}
      </div>
      {data.fallbackReason && <p className="text-xs text-slate-500">AI tier not used: {data.fallbackReason}.</p>}
      {!data.recognised && (
        <p className="text-slate-700">Nothing in the description matched a category, intent stage, country or risk preference, so the rules were left as they were.</p>
      )}
      {data.notes.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
          {data.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </div>
  );
}
