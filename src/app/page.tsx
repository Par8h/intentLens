import type { Metadata } from "next";
import Link from "next/link";
import { assumptions } from "@/components/overview/assumptions";
import { demoSteps, DEMO_SAMPLE, NEWS_SAMPLE } from "@/components/overview/demoSteps";
import { count, intentLabel, money, signedPct, suitabilityLabel } from "@/components/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/primitives";
import { config } from "@/lib/config";
import { buildDealFromRules } from "@/pipeline/dealBuilder";
import { runSimulatedExperiment } from "@/pipeline/experimentRun";
import { runPageAuction } from "@/pipeline/pageAuction";
import { fixtureFor } from "@/pipeline/samples";

// The root page shares the layout's segment, so the "%s · IntentLens" template does not apply.
export const metadata: Metadata = { title: { absolute: "Overview · IntentLens" } };

// The figures quoted in the demo are computed from config and fixtures at build
// time, so editing a campaign or floor can never leave this page out of date.
async function demoFacts() {
  const [ctx, ctl] = await Promise.all([
    runPageAuction({ sampleId: DEMO_SAMPLE, mode: "contextual" }),
    runPageAuction({ sampleId: DEMO_SAMPLE, mode: "control" }),
  ]);
  const seed = config.deals.seedDeals[0];
  const deal = seed ? buildDealFromRules({ rules: seed.rules }).deal : null;
  const { defaultImpressions, defaultSeed } = config.experiment;
  const exp = runSimulatedExperiment({ impressions: defaultImpressions, seed: defaultSeed });
  const goa = fixtureFor(DEMO_SAMPLE);
  const news = fixtureFor(NEWS_SAMPLE);
  return {
    goaIntent: goa ? intentLabel[goa.intent.stage] : "n/a",
    goaSuitability: goa ? suitabilityLabel[goa.suitability.tier] : "n/a",
    newsSuitability: news ? suitabilityLabel[news.suitability.tier] : "n/a",
    newsBlocked: news?.suitability.tier === "blocked",
    ctxWinner: ctx.winnerAd?.advertiser ?? "no campaign",
    ctxPrice: money(ctx.result.clearingPriceCpm),
    ctxViaDeal: ctx.result.winner?.viaDeal ?? null,
    ctlWinner: ctl.winnerAd?.advertiser ?? "no campaign",
    ctlPrice: money(ctl.result.clearingPriceCpm),
    dealId: deal?.id ?? "n/a",
    dealReach: count(deal?.estimatedDailyImpressions ?? 0),
    experimentN: defaultImpressions,
    experimentSeed: defaultSeed,
    ctrLift: signedPct(exp.lift.ctr),
  };
}

export default async function Page() {
  const steps = demoSteps(await demoFacts());
  return (
    <section className="space-y-8">
      <PageHeader title="Contextual targeting that reads intent, not just topic">
        <p className="text-lg">
          IntentLens labels each page with what the reader is trying to do and whether it is a good place for a brand,
          not only what it is about. The label is computed ahead of time, attached to every bid request with one cache
          read, sold as curated deals, and proven with holdout tests.
        </p>
      </PageHeader>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Guided demo: four steps, about five minutes</h2>
        <ol className="grid gap-4 md:grid-cols-2">
          {steps.map((s) => (
            <li key={s.n} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-3">
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                  {s.n}
                </span>
                <h3 className="font-semibold text-slate-900">
                  <span className="sr-only">Step {s.n}: </span>
                  {s.title}
                </h3>
              </div>
              <p className="mt-2 text-sm text-slate-700">{s.body}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                {s.lookFor.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-3 text-sm">
                <Link href={s.href} className="font-medium text-accent underline-offset-2 hover:underline">
                  {s.cta} →
                </Link>
                {s.extra && (
                  <Link href={s.extra.href} className="text-slate-600 underline underline-offset-2 hover:text-slate-900">
                    {s.extra.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
        <p className="text-sm text-slate-600">
          Then read <Link href="/how-it-works" className="text-accent underline underline-offset-2">how it works</Link>: why
          the auction never waits for a model, and how the cost of labelling stays low.
        </p>
      </div>

      <Card title="Assumptions">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
