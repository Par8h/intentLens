import type { ExperimentResult } from "@/core/contracts";
import { experimentPanels, type Bar } from "./bars";

const PANEL_W = 200;
const H = 190;
const TOP = 24;
const BOTTOM = 36;
const PLOT_H = H - TOP - BOTTOM;
const BAR_W = 52;

const armClass = { treatment: "fill-accent", control: "fill-slate-400" };
const armName = { treatment: "Contextual", control: "Control" };

function y(value: number, max: number): number {
  return TOP + PLOT_H * (1 - value / max);
}

function BarMark({ bar, x, max }: { bar: Bar; x: number; max: number }) {
  const top = y(bar.value, max);
  const cx = x + BAR_W / 2;
  const labelY = (bar.ci ? y(bar.ci[1], max) : top) - 6;
  return (
    <g>
      <rect x={x} y={top} width={BAR_W} height={TOP + PLOT_H - top} rx={3} className={armClass[bar.arm]} />
      {bar.ci && (
        // 95% interval whisker: how far the true rate could plausibly sit.
        <g className="stroke-slate-700" strokeWidth={1.5}>
          <line x1={cx} x2={cx} y1={y(bar.ci[0], max)} y2={y(bar.ci[1], max)} />
          <line x1={cx - 8} x2={cx + 8} y1={y(bar.ci[0], max)} y2={y(bar.ci[0], max)} />
          <line x1={cx - 8} x2={cx + 8} y1={y(bar.ci[1], max)} y2={y(bar.ci[1], max)} />
        </g>
      )}
      <text x={cx} y={labelY} textAnchor="middle" className="fill-slate-800 text-[11px] font-medium">{bar.label}</text>
      <text x={cx} y={TOP + PLOT_H + 16} textAnchor="middle" className="fill-slate-500 text-[11px]">{armName[bar.arm]}</text>
    </g>
  );
}

/** Treatment vs control per metric; bars carry printed values so colour is never the only cue. */
export function LiftChart({ result }: { result: ExperimentResult }) {
  const panels = experimentPanels(result);
  const summary = panels.map((p) => `${p.metric}: contextual ${p.bars[0].label}, control ${p.bars[1].label}`).join("; ");
  return (
    <svg
      viewBox={`0 0 ${PANEL_W * panels.length} ${H}`}
      role="img"
      aria-label={`Simulated results. ${summary}.`}
      className="h-auto w-full max-w-3xl"
    >
      {panels.map((p, i) => {
        const x0 = i * PANEL_W;
        return (
          <g key={p.metric}>
            <text x={x0 + PANEL_W / 2} y={14} textAnchor="middle" className="fill-slate-700 text-[12px] font-semibold">{p.metric}</text>
            <line x1={x0 + 30} x2={x0 + PANEL_W - 30} y1={TOP + PLOT_H} y2={TOP + PLOT_H} className="stroke-slate-300" />
            <BarMark bar={p.bars[0]} x={x0 + PANEL_W / 2 - BAR_W - 6} max={p.max} />
            <BarMark bar={p.bars[1]} x={x0 + PANEL_W / 2 + 6} max={p.max} />
          </g>
        );
      })}
    </svg>
  );
}
