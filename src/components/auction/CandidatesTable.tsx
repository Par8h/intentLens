import type { AuctionResult } from "@/core/contracts";
import { money } from "../format";
import { Badge } from "../ui/primitives";

/** Every campaign, eligible first, with the sentences that explain its fate. */
export function CandidatesTable({ result }: { result: AuctionResult }) {
  const winnerId = result.winner?.campaignId;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">Campaigns in the {result.mode} auction</caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-3 py-2">Advertiser</th>
            <th scope="col" className="px-3 py-2">Status</th>
            <th scope="col" className="px-3 py-2 text-right">Relevance</th>
            <th scope="col" className="px-3 py-2 text-right">Bid</th>
            <th scope="col" className="px-3 py-2">Why</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {result.candidates.map((c) => (
            <tr key={c.campaignId} className={c.campaignId === winnerId ? "bg-accent-soft" : c.eligible ? "" : "text-slate-500"}>
              <td className="px-3 py-2 align-top font-medium text-slate-900">
                {c.advertiser}
                <span className="block font-mono text-xs font-normal text-slate-500">{c.campaignId}</span>
              </td>
              <td className="px-3 py-2 align-top">
                {c.campaignId === winnerId ? (
                  <Badge tone="accent">Winner</Badge>
                ) : c.eligible ? (
                  <Badge tone="good">Eligible</Badge>
                ) : (
                  <Badge>Ineligible</Badge>
                )}
                {c.viaDeal && <span className="mt-1 block font-mono text-xs text-slate-500">{c.viaDeal}</span>}
              </td>
              <td className="px-3 py-2 text-right align-top tabular-nums">{c.relevance.toFixed(2)}</td>
              <td className="px-3 py-2 text-right align-top tabular-nums">{c.bidCpm > 0 ? money(c.bidCpm) : "none"}</td>
              <td className="px-3 py-2 align-top">
                <ul className="space-y-0.5 text-xs">
                  {c.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
