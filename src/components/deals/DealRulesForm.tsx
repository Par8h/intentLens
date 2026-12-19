"use client";

import { IntentStageSchema, type DealRules, type SuitabilityTier } from "@/core/contracts";
import { intentLabel, pct, suitabilityLabel } from "../format";
import type { CategoryGroup, GeoOption } from "./types";

type Props = {
  groups: CategoryGroup[];
  geos: GeoOption[];
  rules: DealRules;
  name: string;
  onRules: (r: DealRules) => void;
  onName: (n: string) => void;
  onReset: () => void;
};

// `blocked` pages never enter a deal (matchDeal), so it is not offered as a limit.
const SUITABILITY_LIMITS: SuitabilityTier[] = ["low_risk", "medium_risk", "high_risk"];

const boxClass = "h-4 w-4 accent-accent";
const legendClass = "text-sm font-semibold text-slate-800";
const hintClass = "text-xs text-slate-500";

function toggle<T>(list: T[], item: T, on: boolean): T[] {
  return on ? [...list, item] : list.filter((x) => x !== item);
}

export function DealRulesForm({ groups, geos, rules, name, onRules, onName, onReset }: Props) {
  const set = (patch: Partial<DealRules>) => onRules({ ...rules, ...patch });

  const setTier1 = (tier1: string, on: boolean) => {
    // A whole tier1 replaces its sub-categories, so the rules stay minimal.
    const rest = rules.categories.filter((c) => c !== tier1 && !c.startsWith(`${tier1}.`));
    set({ categories: on ? [...rest, tier1] : rest });
  };

  return (
    <form className="space-y-5 rounded-lg border border-slate-200 bg-white p-4" onSubmit={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-[14rem] flex-1 flex-col gap-1">
          <label htmlFor="deal-name" className={legendClass}>Deal name</label>
          <input
            id="deal-name"
            maxLength={80}
            value={name}
            placeholder="Leave blank to name it from the rules"
            onChange={(e) => onName(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        <button type="button" onClick={onReset} className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
          Reset to the seed deal
        </button>
      </div>

      <fieldset className="space-y-2">
        <legend className={legendClass}>Categories</legend>
        <p className={hintClass}>None ticked means any category.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => {
            const whole = rules.categories.includes(g.tier1);
            return (
              <div key={g.tier1} className="rounded-md border border-slate-200 p-2">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input type="checkbox" className={boxClass} checked={whole} onChange={(e) => setTier1(g.tier1, e.target.checked)} />
                  All {g.tier1Name}
                </label>
                <div className="mt-1 space-y-1 pl-6">
                  {g.categories.map((c) => (
                    <label key={c.id} className={`flex items-center gap-2 text-sm ${whole ? "text-slate-500" : "text-slate-700"}`}>
                      <input
                        type="checkbox"
                        className={boxClass}
                        disabled={whole}
                        checked={whole || rules.categories.includes(c.id)}
                        onChange={(e) => set({ categories: toggle(rules.categories, c.id, e.target.checked) })}
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-3">
        <fieldset className="space-y-2">
          <legend className={legendClass}>Intent stages</legend>
          <p className={hintClass}>None ticked means any intent.</p>
          {IntentStageSchema.options.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className={boxClass} checked={rules.intentStages.includes(s)} onChange={(e) => set({ intentStages: toggle(rules.intentStages, s, e.target.checked) })} />
              {intentLabel[s]}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className={legendClass}>Highest suitability risk allowed</legend>
          <p className={hintClass}>Blocked pages never enter a deal.</p>
          {SUITABILITY_LIMITS.map((t) => (
            <label key={t} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="max-suitability" className={boxClass} checked={rules.maxSuitability === t} onChange={() => set({ maxSuitability: t })} />
              Up to {suitabilityLabel[t].toLowerCase()}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className={legendClass}>Reader countries</legend>
          <p className={hintClass}>None ticked means all traffic. Share = simulated part of each page&apos;s traffic.</p>
          {geos.map((g) => (
            <label key={g.code} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className={boxClass} checked={rules.geo.includes(g.code)} onChange={(e) => set({ geo: toggle(rules.geo, g.code, e.target.checked) })} />
              {g.code} <span className="text-slate-500">({pct(g.share)})</span>
            </label>
          ))}
        </fieldset>
      </div>
    </form>
  );
}
