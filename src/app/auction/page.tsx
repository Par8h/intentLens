import type { Metadata } from "next";
import { Suspense } from "react";
import { AuctionSimulator } from "@/components/auction/AuctionSimulator";
import { config } from "@/lib/config";
import { samplePages } from "@/pipeline/samples";

export const metadata: Metadata = { title: "Auction simulator" };

// The demo script (docs/PRD.md section 8) opens on the travel page.
const DEMO_SAMPLE = "goa-beach-stays";

export default function Page() {
  const samples = samplePages.map(({ id, title }) => ({ id, title }));
  const defaultSampleId = samples.some((s) => s.id === DEMO_SAMPLE) ? DEMO_SAMPLE : samples[0].id;
  // Countries come from config so a new market needs no code change.
  const geos = [...new Set([config.app.defaultGeo, ...Object.keys(config.deals.geoShare)])];
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-slate-900">Auction simulator</h1>
        <p className="max-w-3xl text-slate-600">
          One ad slot, ten fictional campaigns. In contextual mode the bid request carries the page&apos;s pre-computed
          signal, so brands bid on intent and suitability. In control mode it carries only the domain, as most
          non-contextual buying does today.
        </p>
      </header>
      <Suspense>
        <AuctionSimulator samples={samples} geos={geos} defaultGeo={config.app.defaultGeo} defaultSampleId={defaultSampleId} />
      </Suspense>
    </section>
  );
}
