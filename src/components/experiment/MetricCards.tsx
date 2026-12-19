import type { ArmResult, ExperimentResult } from "@/core/contracts";
import { ciRange, count, money, pct, ratePct, signedPct } from "../format";
import { SimulatedTag } from "../ui/primitives";

type Row = {
  metric: string;
  hint: string;
  value: (a: ArmResult) => string;
  ci?: (a: ArmResult) => string;
  lift?: number | null;
  noLift?: string;
};

function rows(r: ExperimentResult): Row[] {
  return [
    { metric: "CTR", hint: "clicks / filled impressions", value: (a) => ratePct(a.ctr.value), ci: (a) => ciRange(a.ctr.ci95), lift: r.lift.ctr, noLift: "control had no clicks" },
    { metric: "Conversion rate", hint: "conversions / clicks", value: (a) => ratePct(a.cvr.value, 1), ci: (a) => ciRange(a.cvr.ci95, 1), lift: r.lift.cvr, noLift: "control had no conversions" },
    { metric: "Publisher eCPM", hint: "revenue per 1,000 impressions", value: (a) => money(a.ecpm), lift: r.lift.ecpm, noLift: "control earned nothing" },
    { metric: "Fill rate", hint: "impressions with a winning bid", value: (a) => pct(a.fillRate) },
    { metric: "Coverage", hint: "impressions with a page-level signal", value: (a) => pct(a.coverage) },
  ];
}

function liftTone(lift: number | null | undefined): string {
  if (lift === null || lift === undefined || lift === 0) return "text-slate-700";
  return lift > 0 ? "text-emerald-700" : "text-red-700";
}

export function MetricCards({ result }: { result: ExperimentResult }) {
  const { treatment: t, control: c } = result.arms;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows(result).map((row) => (
        <section key={row.metric} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">{row.metric}</h3>
              <p className="text-xs text-slate-500">{row.hint}</p>
            </div>
            <SimulatedTag />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            {([["Contextual", t], ["Control", c]] as const).map(([label, arm]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-lg font-semibold text-slate-900">{row.value(arm)}</dd>
                {row.ci && <dd className="text-xs text-slate-500">95% CI {row.ci(arm)}</dd>}
              </div>
            ))}
          </dl>
          {row.lift !== undefined && (
            <p className={`mt-2 text-sm font-medium ${liftTone(row.lift)}`} title={row.lift === null ? row.noLift : undefined}>
              Lift {signedPct(row.lift)}
              {row.lift === null && <span className="font-normal text-slate-500"> ({row.noLift})</span>}
            </p>
          )}
        </section>
      ))}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">Counts</h3>
          <SimulatedTag />
        </div>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="font-normal" scope="col"><span className="sr-only">Count</span></th>
              <th className="font-normal" scope="col">Contextual</th>
              <th className="font-normal" scope="col">Control</th>
            </tr>
          </thead>
          <tbody className="text-slate-800">
            {(["impressions", "filled", "clicks", "conversions"] as const).map((k) => (
              <tr key={k}>
                <th scope="row" className="py-0.5 text-left font-normal capitalize text-slate-600">{k}</th>
                <td>{count(t[k])}</td>
                <td>{count(c[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
