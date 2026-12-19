import type { Metadata } from "next";
import { Suspense } from "react";
import { ExperimentRunner } from "@/components/experiment/ExperimentRunner";
import { config } from "@/lib/config";

export const metadata: Metadata = { title: "Experiment" };

export default function Page() {
  const { defaultImpressions, defaultSeed, minImpressions, maxImpressions } = config.experiment;
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-slate-900">Experiment</h1>
        <p className="max-w-3xl text-slate-600">
          A simulated holdout test. Each impression lands on a sample page (weighted by its traffic) and goes to either the
          contextual arm, where the bid request carries the page signal, or the control arm, where it carries only the
          domain. Click and conversion odds come from the assumptions in <code className="font-mono text-sm">config/experiment.json</code>,
          not from real traffic.
        </p>
        <p className="max-w-3xl text-sm text-slate-600">
          A real rollout would measure the same things live: CTR and conversions from advertiser pixels, publisher eCPM and
          fill, and coverage, on a randomised holdout of traffic.
        </p>
      </header>
      <Suspense>
        <ExperimentRunner limits={{ defaultImpressions, defaultSeed, minImpressions, maxImpressions }} />
      </Suspense>
    </section>
  );
}
