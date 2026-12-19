"use client";

import { useState } from "react";
import type { AnalyzeRequest } from "@/core/contracts";
import { CompareResponseSchema, type CompareResponse, type LlmOrigin } from "@/core/featureContracts";
import { errorTitle, postJson, type ApiResult } from "../api";
import { intentLabel, ms, suitabilityLabel } from "../format";
import { Badge, Card, ErrorBox, Spinner } from "../ui/primitives";

const originLabel: Record<LlmOrigin, string> = {
  fixture: "pre-computed when the sample fixtures were generated",
  cache: "from the label cache",
  live: "labelled just now",
};

// The comparison carries raw enum values; show them with the same words as the signal card.
const labels: Record<string, Record<string, string>> = { intent: intentLabel, suitability: suitabilityLabel };
const shown = (field: string, value: string) => labels[field]?.[value] ?? value;

function MatchBadge({ agree }: { agree: boolean | null }) {
  if (agree === null) return <span className="text-xs text-slate-500">overlap</span>;
  return agree ? <Badge tone="good">Same</Badge> : <Badge tone="warn">Differs</Badge>;
}

function Table({ data }: { data: CompareResponse }) {
  const th = "px-1.5 py-1.5 sm:px-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  const td = "px-1.5 py-1.5 align-top text-left text-sm text-slate-800 hyphens-auto sm:px-2";
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Built-in classifier and AI model labels for the same page</caption>
        <thead>
          <tr className="border-b border-slate-200">
            <th scope="col" className={`${th} w-[30%] sm:w-[22%]`}>Field</th>
            <th scope="col" className={th}>Built-in classifier</th>
            <th scope="col" className={th}>AI model</th>
            <th scope="col" className={`${th} hidden w-[14%] sm:table-cell`}>Match</th>
          </tr>
        </thead>
        <tbody>
          {data.fields.map((f) => (
            <tr key={f.field} className="border-b border-slate-100">
              <th scope="row" className={`${td} font-medium text-slate-600`}>
                {f.label}
                {/* On phones the Match column is hidden and the badge sits under the field name. */}
                <span className="mt-1 block sm:hidden"><MatchBadge agree={f.agree} /></span>
              </th>
              <td className={td}>{shown(f.field, f.heuristic)}</td>
              <td className={td}>{shown(f.field, f.llm)}</td>
              <td className={`${td} hidden sm:table-cell`}>
                <MatchBadge agree={f.agree} />
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className={`${td} font-medium text-slate-600`}>Time to label</th>
            <td className={td}>{ms(data.heuristic.latencyMs)}</td>
            <td className={td}>{data.llm ? ms(data.llm.latencyMs) : "n/a"}</td>
            <td className={`${td} hidden sm:table-cell`} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Result({ data }: { data: CompareResponse }) {
  if (!data.llm || !data.agreement || !data.llmFrom) {
    return (
      <p className="text-sm text-slate-600">
        No AI label to compare with: {data.llmUnavailableReason}. The built-in classifier labelled this page as{" "}
        <strong>{data.heuristic.categories[0]?.name}</strong>, intent <strong>{intentLabel[data.heuristic.intent.stage]}</strong>. Sample
        pages always have a pre-computed AI label to compare against.
      </p>
    );
  }
  const { agreed, total } = data.agreement;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">
        The two agree on <strong>{agreed} of {total}</strong> single-value fields. AI label from {data.llm.model ?? "the model"},{" "}
        {originLabel[data.llmFrom]}.
      </p>
      <Table data={data} />
      <p className="text-xs text-slate-500">
        The built-in classifier is free and takes milliseconds, so it labels every page. The AI tier costs a model call,
        so at scale it would run only where they are likely to disagree or the page earns enough to justify it.
      </p>
    </div>
  );
}

/** Runs /api/compare for the request the Analyzer just answered. */
export function ClassifierComparison({ request }: { request: AnalyzeRequest }) {
  const key = JSON.stringify(request);
  const [state, setState] = useState<{ key: string; res: ApiResult<CompareResponse> | null } | null>(null);
  const current = state?.key === key ? state : null;
  const busy = current !== null && current.res === null;
  const live = !("sampleId" in request);

  const run = async () => {
    setState({ key, res: null });
    const res = await postJson("/api/compare", request, CompareResponseSchema);
    setState((s) => (s?.key === key ? { key, res } : s));
  };

  return (
    <Card
      title="Built-in vs AI labels"
      aside={
        <button type="button" onClick={run} disabled={busy} className="text-sm font-medium text-accent hover:underline disabled:opacity-50">
          {current?.res ? "Compare again" : "Compare"}
        </button>
      }
    >
      <div aria-live="polite">
        {busy && <Spinner label="Labelling with both classifiers…" />}
        {current?.res && !current.res.ok && <ErrorBox title={errorTitle[current.res.error.code]} message={current.res.error.message} />}
        {current?.res?.ok && <Result data={current.res.data} />}
        {!current && (
          <p className="text-sm text-slate-500">
            See how the free built-in classifier and the AI model label the same page, field by field.
            {live && " This counts as one live analysis."}
          </p>
        )}
      </div>
    </Card>
  );
}
