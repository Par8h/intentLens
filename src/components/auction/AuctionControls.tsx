"use client";

import { useState, type FormEvent } from "react";
import type { AuctionMode } from "@/core/contracts";

export type PageChoice = { kind: "sample"; id: string } | { kind: "last" } | { kind: "url"; url: string };

type Props = {
  samples: { id: string; title: string }[];
  geos: string[];
  lastTitle: string | null;
  page: PageChoice;
  geo: string;
  mode: AuctionMode;
  compare: boolean;
  busy: boolean;
  onPage: (p: PageChoice) => void;
  onGeo: (g: string) => void;
  onMode: (m: AuctionMode) => void;
  onCompare: (c: boolean) => void;
};

const selectClass = "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";

function pageValue(p: PageChoice): string {
  return p.kind === "sample" ? `sample:${p.id}` : p.kind;
}

export function AuctionControls(props: Props) {
  const { samples, geos, lastTitle, page, geo, mode, compare, busy } = props;
  const [url, setUrl] = useState(page.kind === "url" ? page.url : "");
  const [editingUrl, setEditingUrl] = useState(page.kind === "url");

  const pickPage = (value: string) => {
    if (value === "url") return setEditingUrl(true);
    setEditingUrl(false);
    props.onPage(value === "last" ? { kind: "last" } : { kind: "sample", id: value.slice("sample:".length) });
  };
  const submitUrl = (e: FormEvent) => {
    e.preventDefault();
    if (url.trim()) props.onPage({ kind: "url", url: url.trim() });
  };

  return (
    <div className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex min-w-[16rem] flex-1 flex-col gap-1">
        <label htmlFor="auction-page" className="text-sm text-slate-600">Page</label>
        <select id="auction-page" className={selectClass} value={editingUrl ? "url" : pageValue(page)} onChange={(e) => pickPage(e.target.value)}>
          <optgroup label="Sample pages">
            {samples.map((s) => (
              <option key={s.id} value={`sample:${s.id}`}>{s.title}</option>
            ))}
          </optgroup>
          <optgroup label="Other">
            {lastTitle && <option value="last">Last analyzed: {lastTitle}</option>}
            <option value="url">Any web address…</option>
          </optgroup>
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="auction-geo" className="text-sm text-slate-600">Reader country</label>
        <select id="auction-geo" className={selectClass} value={geo} onChange={(e) => props.onGeo(e.target.value)}>
          {geos.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
      </div>

      <fieldset className="flex flex-col gap-1" disabled={compare}>
        <legend className="text-sm text-slate-600">Mode</legend>
        <div className="flex rounded-md border border-slate-300 p-0.5">
          {(["contextual", "control"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={!compare && mode === m}
              onClick={() => props.onMode(m)}
              className={`rounded px-3 py-1.5 text-sm ${!compare && mode === m ? "bg-accent text-white" : "text-slate-600 hover:bg-slate-100"} disabled:cursor-not-allowed`}
            >
              {m === "contextual" ? "Contextual" : "Control"}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
        <input type="checkbox" checked={compare} onChange={(e) => props.onCompare(e.target.checked)} className="h-4 w-4 accent-accent" />
        Compare both
      </label>

      {editingUrl && (
        <form onSubmit={submitUrl} className="flex w-full flex-col gap-2 sm:flex-row">
          <label htmlFor="auction-url" className="sr-only">Web address</label>
          <input
            id="auction-url"
            type="url"
            required
            placeholder="https://... (an unanalyzed page gets the domain fallback)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={`${selectClass} flex-1`}
          />
          <button type="submit" disabled={busy || !url.trim()} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
            Run auction
          </button>
        </form>
      )}
    </div>
  );
}
