"use client";

import { useState, type FormEvent } from "react";
import type { AnalyzeRequest } from "@/core/contracts";

export type SampleOption = { id: string; title: string; publisher: string; section: string };

type Tab = "sample" | "url" | "text";

type Props = {
  samples: SampleOption[];
  allowLiveFetch: boolean;
  maxTextChars: number;
  selectedSampleId: string | null;
  busy: boolean;
  onSubmit: (req: AnalyzeRequest) => void;
};

const tabClass = (active: boolean) =>
  active
    ? "rounded-md bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
    : "rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100";

const inputClass = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";
const buttonClass = "rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";

export function AnalyzerInput({ samples, allowLiveFetch, maxTextChars, selectedSampleId, busy, onSubmit }: Props) {
  const [tab, setTab] = useState<Tab>("sample");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");

  const submitUrl = (e: FormEvent) => {
    e.preventDefault();
    if (url.trim()) onSubmit({ url: url.trim() });
  };
  const submitText = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onSubmit(title.trim() ? { text, title: title.trim() } : { text });
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div role="tablist" aria-label="Input type" className="mb-4 flex gap-1">
        <button role="tab" aria-selected={tab === "sample"} className={tabClass(tab === "sample")} onClick={() => setTab("sample")}>
          Sample page
        </button>
        {allowLiveFetch && (
          <button role="tab" aria-selected={tab === "url"} className={tabClass(tab === "url")} onClick={() => setTab("url")}>
            Web address
          </button>
        )}
        <button role="tab" aria-selected={tab === "text"} className={tabClass(tab === "text")} onClick={() => setTab("text")}>
          Paste text
        </button>
      </div>

      {tab === "sample" && (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Sample pages">
          {samples.map((s) => {
            const active = s.id === selectedSampleId;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() => onSubmit({ sampleId: s.id })}
                  className={`h-full w-full rounded-md border px-3 py-2 text-left text-sm disabled:opacity-60 ${
                    active ? "border-accent bg-accent-soft" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="block font-medium text-slate-900">{s.title}</span>
                  <span className="text-xs text-slate-500">
                    {s.publisher} · {s.section}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {tab === "url" && (
        <form onSubmit={submitUrl} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="analyze-url" className="sr-only">Web address</label>
          <input id="analyze-url" type="url" required placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
          <button type="submit" disabled={busy || !url.trim()} className={buttonClass}>Analyze</button>
        </form>
      )}

      {tab === "text" && (
        <form onSubmit={submitText} className="space-y-2">
          <label htmlFor="analyze-title" className="text-sm text-slate-600">Title (optional)</label>
          <input id="analyze-title" maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          <label htmlFor="analyze-text" className="block text-sm text-slate-600">Article text</label>
          <textarea id="analyze-text" rows={8} maxLength={maxTextChars} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} />
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">{text.length.toLocaleString()} / {maxTextChars.toLocaleString()} characters</span>
            <button type="submit" disabled={busy || !text.trim()} className={buttonClass}>Analyze</button>
          </div>
        </form>
      )}
    </div>
  );
}
