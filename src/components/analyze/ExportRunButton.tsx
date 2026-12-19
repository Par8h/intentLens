"use client";

import { useState } from "react";
import type { ContextSignal } from "@/core/contracts";
import { RunExportSchema } from "@/core/featureContracts";
import { exportFileName } from "@/core/runExport";
import { postJson } from "../api";

export type ExportDefaults = { geo: string; impressions: number; seed: number };

type State = { kind: "idle" } | { kind: "busy" } | { kind: "done"; file: string } | { kind: "error"; message: string };

function download(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // Revoke after the click has been handled, or some browsers cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Recomputes the run on the server (auction in both modes + experiment) and saves it as one JSON file. */
export function ExportRunButton({ signal, defaults }: { signal: ContextSignal; defaults: ExportDefaults }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const run = async () => {
    setState({ kind: "busy" });
    const res = await postJson("/api/export", { signal, ...defaults }, RunExportSchema);
    if (!res.ok) {
      setState({ kind: "error", message: res.error.message });
      return;
    }
    const file = exportFileName(res.data.signal, res.data.exportedAt);
    download(file, res.data);
    setState({ kind: "done", file });
  };

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={run}
        disabled={state.kind === "busy"}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {state.kind === "busy" ? "Preparing…" : "Download run (JSON)"}
      </button>
      <p className="text-xs text-slate-500" aria-live="polite">
        {state.kind === "done" && `Saved ${state.file}.`}
        {state.kind === "error" && `Export failed: ${state.message}`}
        {(state.kind === "idle" || state.kind === "busy") &&
          `Signal, both auction modes and a simulated experiment (${defaults.geo}, ${defaults.impressions.toLocaleString("en-US")} impressions, seed ${defaults.seed}).`}
      </p>
    </div>
  );
}
