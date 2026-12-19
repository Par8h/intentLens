import type { AuctionResponse } from "@/core/contracts";
import { SimulatedTag } from "../ui/primitives";

/**
 * The latency rule made visible: the auction spends a few ms reading a cached
 * signal, never the seconds a classifier would need. Widths are shares of tmax.
 */
export function TimingStrip({ data }: { data: AuctionResponse }) {
  const { cacheLookup, auction } = data.result.timingsMs;
  const tmax = data.bidRequest.tmax;
  const share = (n: number) => `${Math.max(1, (n / tmax) * 100)}%`;
  const spare = Math.max(0, tmax - cacheLookup - auction);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Time budget (tmax {tmax} ms)</h3>
        <SimulatedTag />
      </div>
      <div className="flex h-4 w-full overflow-hidden rounded bg-slate-100" aria-hidden>
        <div className="bg-accent" style={{ width: share(cacheLookup) }} />
        <div className="bg-teal-300" style={{ width: share(auction) }} />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <li>
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-accent" aria-hidden />
          Signal cache lookup: {cacheLookup} ms
        </li>
        <li>
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-teal-300" aria-hidden />
          Auction: {auction} ms
        </li>
        <li>Unused: {spare} ms</li>
        <li>Classification at bid time: 0 ms (it ran earlier, offline)</li>
      </ul>
    </div>
  );
}
