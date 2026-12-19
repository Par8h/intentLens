import type { ExportRequest, RunExport } from "@/core/featureContracts";
import { assembleRunExport } from "@/core/runExport";
import { config as appConfig } from "@/lib/config";
import { appVersion, getEnv } from "@/lib/env";
import { runSimulatedExperiment, type ExperimentDeps, defaultExperimentDeps } from "./experimentRun";
import { defaultAuctionDeps, runPageAuction, type AuctionDeps } from "./pageAuction";

export type ExportDeps = {
  auction: AuctionDeps;
  experiment: ExperimentDeps;
  appVersion: string;
  now: () => number;
};

export function defaultExportDeps(): ExportDeps {
  return {
    auction: defaultAuctionDeps(),
    experiment: defaultExperimentDeps(),
    appVersion: appVersion(getEnv()),
    now: Date.now,
  };
}

/**
 * Recomputes a run from the client's signal: both auction modes and the
 * simulated experiment. Nothing is fetched or classified, so the same inputs
 * give the same file apart from `exportedAt`.
 */
export async function buildRunExport(input: ExportRequest, deps: ExportDeps = defaultExportDeps()): Promise<RunExport> {
  const exp = appConfig.experiment;
  const geo = input.geo ?? deps.auction.config.app.defaultGeo;
  const impressions = input.impressions ?? exp.defaultImpressions;
  const seed = input.seed ?? exp.defaultSeed;

  const [contextual, control] = await Promise.all([
    runPageAuction({ signal: input.signal, mode: "contextual", geo }, deps.auction),
    runPageAuction({ signal: input.signal, mode: "control", geo }, deps.auction),
  ]);
  const experiment = runSimulatedExperiment({ impressions, seed, geo }, deps.experiment);

  return assembleRunExport({
    appVersion: deps.appVersion,
    exportedAt: new Date(deps.now()).toISOString(),
    geo,
    impressions,
    seed,
    signal: input.signal,
    contextual,
    control,
    experiment,
  });
}
