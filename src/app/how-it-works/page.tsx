import type { Metadata } from "next";
import { ArchitectureDiagram } from "@/components/howItWorks/ArchitectureDiagram";
import { risks, rollout, tiers } from "@/components/howItWorks/content";
import { ms } from "@/components/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/primitives";
import { config } from "@/lib/config";

export const metadata: Metadata = { title: "How it works" };

const th = "border-b border-slate-200 px-3 py-2 text-left font-medium text-slate-600";
const td = "border-b border-slate-100 px-3 py-2 align-top text-slate-800";

function duration(seconds: number): string {
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h`;
  const days = Math.round(seconds / 86400);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

// Every number on this page is read from config, so tuning a value updates the explanation too.
export default function Page() {
  const { tmaxMs, simulatedTimingsMs: t } = config.auction;
  const { fetch, llm, rateLimit, cache, lowConfidenceThreshold } = config.app;
  const spare = Math.max(0, tmaxMs - t.cacheLookup - t.auction);
  const ttls = Object.entries(cache.ttlSecondsBySection).sort((a, b) => a[1] - b[1]);

  return (
    <section className="space-y-8">
      <PageHeader title="How it works">
        <p>
          Two worlds, one rule: anything slow happens offline, ahead of time, once per URL. The auction only reads what
          is already there.
        </p>
      </PageHeader>

      <Card title="Architecture">
        <ArchitectureDiagram />
      </Card>

      <Card title="Offline vs real time">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr>
                <th scope="col" className={th}><span className="sr-only">Aspect</span></th>
                <th scope="col" className={th}>Offline</th>
                <th scope="col" className={th}>Real time</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row" className={`${td} text-left font-medium`}>Runs</th><td className={td}>Once per URL, again when its label expires</td><td className={td}>On every impression</td></tr>
              <tr><th scope="row" className={`${td} text-left font-medium`}>Does</th><td className={td}>Fetch, extract, classify, store</td><td className={td}>Read label, add segments and deals, run auction</td></tr>
              <tr><th scope="row" className={`${td} text-left font-medium`}>Time allowed</th><td className={td}>Seconds (fetch up to {ms(fetch.timeoutMs)}, LLM up to {ms(llm.timeoutMs)})</td><td className={td}>Milliseconds, inside tmax ({tmaxMs} ms here)</td></tr>
              <tr><th scope="row" className={`${td} text-left font-medium`}>If it fails</th><td className={td}>Rules-only label with the reason, or the page keeps its fallback</td><td className={td}>Domain fallback label; the bid still goes out</td></tr>
              <tr><th scope="row" className={`${td} text-left font-medium`}>In this prototype</th><td className={td}><code>src/pipeline</code>: analyzePage, classify, fetchPage</td><td className={td}><code>src/pipeline/pageAuction</code> and <code>src/core</code>: no network, no model</td></tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Latency budget per bid">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm">
            <thead>
              <tr><th scope="col" className={th}>Step</th><th scope="col" className={th}>Budget</th><th scope="col" className={th}>Note</th></tr>
            </thead>
            <tbody>
              <tr><td className={td}>Read the page label</td><td className={td}>{t.cacheLookup} ms</td><td className={td}>One key lookup; production target under 5 ms at p99</td></tr>
              <tr><td className={td}>Enrich the request and run the auction</td><td className={td}>{t.auction} ms</td><td className={td}>Pure computation over config</td></tr>
              <tr><td className={td}>Classify the page</td><td className={td}>0 ms</td><td className={td}>Already done offline; never on this path</td></tr>
              <tr><td className={td}>Left for buyers (DSPs) to bid</td><td className={td}>{spare} ms</td><td className={td}>Most of the budget belongs to them</td></tr>
              <tr className="font-medium"><td className={td}>Total (tmax)</td><td className={td}>{tmaxMs} ms</td><td className={td}>Exchanges typically allow about 100 ms; this demo&apos;s bid request uses the configured {tmaxMs} ms</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-600">Step times are simulated values from <code>config/auction.json</code>.</p>
      </Card>

      <Card title="Tiered cost">
        <p className="mb-3 text-sm text-slate-700">
          Labelling cost grows with the number of distinct URLs to label, not with impressions: one label serves every
          auction on that page until it expires. Traffic is concentrated, so a small share of URLs carries most
          impressions, and only those (plus the uncertain ones) need the expensive tier.
        </p>
        <ul className="grid gap-3 md:grid-cols-3">
          {tiers.map((tier) => (
            <li key={tier.name} className="rounded-md border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-900">{tier.name}</p>
              <p className="mt-1 text-sm text-slate-700">{tier.when}</p>
              <p className="mt-1 text-xs text-slate-600">{tier.cost}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-slate-700">
          Levers, all in config: label expiry by section (
          {ttls.map(([section, s], i) => (
            <span key={section}>{i > 0 && ", "}{section} {duration(s)}</span>
          ))}
          ), the confidence below which a label is treated as uncertain ({lowConfidenceThreshold}), and a cap of{" "}
          {rateLimit.maxLiveAnalyses} live analyses per visitor every {duration(rateLimit.windowSeconds)} in this demo.
        </p>
      </Card>

      <Card title="Rollout plan">
        <ol className="grid gap-3 md:grid-cols-3">
          {rollout.map((r) => (
            <li key={r.stage} className="rounded-md border border-slate-200 p-3 text-sm">
              <h3 className="font-semibold text-slate-900">{r.stage}</h3>
              <p className="mt-1 text-slate-700">{r.what}</p>
              <p className="mt-2 text-slate-700"><span className="font-medium">Measure:</span> {r.measure}</p>
              <p className="mt-1 text-slate-700"><span className="font-medium">Move on when:</span> {r.gate}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Risks and mitigations">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm">
            <thead><tr><th scope="col" className={th}>Risk</th><th scope="col" className={th}>Mitigation</th></tr></thead>
            <tbody>
              {risks.map((r) => (
                <tr key={r.risk}><td className={`${td} font-medium`}>{r.risk}</td><td className={td}>{r.mitigation}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
