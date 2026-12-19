import Link from "next/link";
import type { DealResponse } from "@/core/contracts";
import { count, money } from "../format";
import { CopyButton } from "../ui/CopyButton";
import { JsonView } from "../ui/JsonView";
import { Badge, Card, SimulatedTag } from "../ui/primitives";

function PageList({ pages, tone }: { pages: DealResponse["excludedPages"]; tone: "in" | "out" }) {
  if (pages.length === 0) {
    return <p className="text-sm text-slate-500">{tone === "in" ? "No sample page matches these rules. Loosen a rule." : "Every sample page matches."}</p>;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {pages.map((p) => (
        <li key={p.sampleId} className="py-2">
          <p className="text-sm font-medium text-slate-800">{p.title}</p>
          <p className={`text-xs ${tone === "in" ? "text-emerald-700" : "text-slate-500"}`}>{p.reason}</p>
        </li>
      ))}
    </ul>
  );
}

export function DealResult({ data }: { data: DealResponse }) {
  const { deal, excludedPages, seedDeal } = data;
  const snippet = { pmp: deal.pmpSnippet };
  return (
    <div className="space-y-4">
      <Card title="Deal">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-2xl font-semibold text-slate-900">{deal.id}</p>
            <p className="text-sm text-slate-600">{deal.name}</p>
            {seedDeal ? (
              <Badge tone="accent">
                Seed deal{seedDeal.buyers.length > 0 ? `: bought by ${seedDeal.buyers.join(", ")} in the auction` : ""}
              </Badge>
            ) : (
              <p className="text-xs text-slate-500">New deal: it appears in the pmp snippet below, not in the auction&apos;s seed deals.</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <dt className="text-slate-500">Deal floor</dt>
            <dd className="font-medium text-slate-900">{money(deal.floorCpm)} CPM</dd>
            <dt className="text-slate-500">Matching pages</dt>
            <dd className="font-medium text-slate-900">{deal.matchingPages.length} of {deal.matchingPages.length + excludedPages.length}</dd>
            <dt className="flex items-center gap-2 text-slate-500">Daily reach <SimulatedTag /></dt>
            <dd className="font-medium text-slate-900">{count(deal.estimatedDailyImpressions)} impressions</dd>
          </dl>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          The ID is a hash of the rules, so the same rules always give the same ID. Floor = the priciest included category
          floor times the strongest included intent multiplier. Reach = matching pages&apos; simulated daily impressions times
          the share of traffic from the chosen countries.
          {seedDeal && (
            <>
              {" "}See it win on the <Link href="/auction?sample=goa-beach-stays" className="text-accent underline">auction screen</Link>.
            </>
          )}
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title={`Matching pages (${deal.matchingPages.length})`}>
          <PageList pages={deal.matchingPages} tone="in" />
        </Card>
        <Card title={`Left out (${excludedPages.length})`}>
          <PageList pages={excludedPages} tone="out" />
        </Card>
      </div>

      <Card title="What a DSP sees in imp.pmp" aside={<CopyButton text={JSON.stringify(snippet, null, 2)} label="Copy snippet" />}>
        <JsonView value={snippet} label="pmp snippet" />
      </Card>
    </div>
  );
}
