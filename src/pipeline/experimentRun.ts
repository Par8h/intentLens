import type { ExperimentRequest, ExperimentResult } from "@/core/contracts";
import { runExperiment } from "@/core/experiment";
import { config as appConfig, type Config } from "@/lib/config";
import { PipelineInputError } from "./inputError";
import { fixturePages, type FixturePage } from "./samples";

export type ExperimentDeps = {
  config: Pick<Config, "app" | "campaigns" | "auction" | "deals" | "experiment">;
  pages: FixturePage[];
};

export function defaultExperimentDeps(): ExperimentDeps {
  return { config: appConfig, pages: fixturePages() };
}

/** Simulated holdout test over the sample fixtures; same request, same numbers. */
export function runSimulatedExperiment(input: ExperimentRequest, deps: ExperimentDeps = defaultExperimentDeps()): ExperimentResult {
  const { config, pages } = deps;
  const { minImpressions, maxImpressions } = config.experiment;
  // One loop per impression, so the cap is what keeps the route inside its time budget.
  if (input.impressions < minImpressions || input.impressions > maxImpressions) {
    throw new PipelineInputError(
      "BAD_INPUT",
      `Impressions must be between ${minImpressions.toLocaleString("en-US")} and ${maxImpressions.toLocaleString("en-US")}`,
    );
  }
  return runExperiment({
    pages,
    campaigns: config.campaigns,
    auction: config.auction,
    deals: config.deals,
    experiment: config.experiment,
    geo: input.geo ?? config.app.defaultGeo,
    impressions: input.impressions,
    seed: input.seed,
  });
}
