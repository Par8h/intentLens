import type { AuctionResponse, ContextSignal, ExperimentResult } from "./contracts";
import { EXPORT_VERSION, RunExportSchema, type RunExport } from "./featureContracts";
import { SCHEMA_VERSION } from "./contracts";

export type RunExportParts = {
  appVersion: string;
  exportedAt: string;
  geo: string;
  impressions: number;
  seed: number;
  signal: ContextSignal;
  contextual: AuctionResponse;
  control: AuctionResponse;
  experiment: ExperimentResult;
};

// The file travels without the UI, so it must carry the "simulated" label itself (CLAUDE.md rule 7).
export const EXPORT_NOTE =
  "Auction prices, deal reach and experiment metrics are simulated from config and sample pages; no real traffic or bidding is involved.";

function winnerName(res: AuctionResponse): string | null {
  return res.winnerAd?.advertiser ?? res.result.winner?.campaignId ?? null;
}

/** One self-describing record of a demo run: the label, both auction modes and the holdout test. */
export function assembleRunExport(p: RunExportParts): RunExport {
  return RunExportSchema.parse({
    kind: "intentlens-run",
    exportVersion: EXPORT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: p.appVersion,
    exportedAt: p.exportedAt,
    simulated: true,
    note: EXPORT_NOTE,
    inputs: {
      page: { url: p.signal.url, title: p.signal.title },
      geo: p.geo,
      impressions: p.impressions,
      seed: p.seed,
    },
    summary: {
      contextualClearingCpm: p.contextual.result.clearingPriceCpm,
      controlClearingCpm: p.control.result.clearingPriceCpm,
      contextualWinner: winnerName(p.contextual),
      controlWinner: winnerName(p.control),
      ctrLift: p.experiment.lift.ctr,
      verdict: p.experiment.verdict,
    },
    signal: p.signal,
    auction: { contextual: p.contextual, control: p.control },
    experiment: p.experiment,
  });
}

/** A file name that sorts by date and says which page it is about. */
export function exportFileName(signal: ContextSignal, exportedAt: string): string {
  const slug =
    signal.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "page";
  return `intentlens-run-${exportedAt.slice(0, 10)}-${slug}.json`;
}
