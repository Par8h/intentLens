import type { ReactNode } from "react";
import type { Tone } from "../format";

const toneClass: Record<Tone, string> = {
  neutral: "border-slate-200 bg-slate-50 text-slate-700",
  accent: "border-teal-200 bg-accent-soft text-accent",
  good: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  bad: "border-red-200 bg-red-50 text-red-800",
};

export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClass[tone]}`}>
      {children}
    </span>
  );
}

export function Card({ title, children, aside }: { title?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      {(title || aside) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** Horizontal 0..1 bar; the number is printed too, so colour is never the only cue. */
export function Meter({ value, label, max = 1 }: { value: number; label: string; max?: number }) {
  const width = `${Math.max(0, Math.min(1, value / max)) * 100}%`;
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 w-full rounded-full bg-slate-100">
      <div className="h-2 rounded-full bg-accent" style={{ width }} />
    </div>
  );
}

export function SimulatedTag() {
  return <Badge tone="warn">Simulated</Badge>;
}

export function ErrorBox({ title, message }: { title: string; message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{message}</p>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-accent" aria-hidden />
      {label}
    </div>
  );
}
