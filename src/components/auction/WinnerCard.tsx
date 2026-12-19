import type { AuctionResponse } from "@/core/contracts";
import { money } from "../format";
import { Badge } from "../ui/primitives";

export const modeLabel = { contextual: "Contextual", control: "Control (no page context)" } as const;

export function WinnerCard({ data }: { data: AuctionResponse }) {
  const { result, winnerAd } = data;
  const eligible = result.candidates.filter((c) => c.eligible).length;
  return (
    <section aria-label={`${modeLabel[result.mode]} winner`} className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{modeLabel[result.mode]}</h3>
        {result.winner?.viaDeal && <Badge tone="accent">Won through deal {result.winner.viaDeal}</Badge>}
      </div>
      {winnerAd && result.winner ? (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">
            Ad · {winnerAd.advertiser} · {winnerAd.name}
          </p>
          <p className="mt-1 font-semibold text-slate-900">{winnerAd.headline}</p>
          <p className="text-sm text-slate-700">{winnerAd.body}</p>
          <span className="mt-2 inline-block rounded bg-accent px-2 py-0.5 text-xs font-medium text-white">{winnerAd.cta}</span>
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-600">
          No eligible bid: the impression goes unfilled.
        </p>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-slate-500">Clearing price</dt>
          <dd className="text-lg font-semibold tabular-nums text-slate-900">{money(result.clearingPriceCpm)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Floor</dt>
          <dd className="text-lg tabular-nums text-slate-900">{money(result.floorCpm)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Eligible bids</dt>
          <dd className="text-lg tabular-nums text-slate-900">
            {eligible} / {result.candidates.length}
          </dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-slate-500">CPM in USD, first-price auction: the winner pays its bid.</p>
    </section>
  );
}
