import type { AuctionResponse, SignalOrigin } from "@/core/contracts";
import { intentLabel, suitabilityLabel } from "../format";
import { Card } from "../ui/primitives";
import { JsonView } from "../ui/JsonView";
import { CandidatesTable } from "./CandidatesTable";
import { TimingStrip } from "./TimingStrip";

// The fields page context adds to the request; control mode sends none of them.
const CONTEXT_PATHS = ["site.cat", "site.pagecat", "site.content", "imp[].pmp", "imp[].bidfloor"];

const originText: Record<SignalOrigin, string> = {
  fixture: "Signal read from a pre-computed fixture.",
  cache: "Signal read from this server's cache: the page was analyzed earlier.",
  client: "Signal sent back by your browser from the analyzer, because serverless instances do not share memory.",
  domain_fallback:
    "This page has not been analyzed, so the auction used a cautious domain-level fallback instead of waiting. Analyze it first to get page-level context.",
};

export function SignalNote({ data }: { data: AuctionResponse }) {
  const { signal, signalFrom } = data;
  const warn = signalFrom === "domain_fallback";
  return (
    <p className={`rounded-md border px-3 py-2 text-sm ${warn ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
      {originText[signalFrom]}{" "}
      <span className="text-slate-500">
        {signal.categories[0]?.name} · {intentLabel[signal.intent.stage]} · {suitabilityLabel[signal.suitability.tier]}
      </span>
    </p>
  );
}

/** Full detail for one mode: time budget, every candidate, and the bid request sent. */
export function AuctionRun({ data }: { data: AuctionResponse }) {
  const contextual = data.result.mode === "contextual";
  return (
    <div className="space-y-4">
      <TimingStrip data={data} />
      <Card title="Candidates">
        <CandidatesTable result={data.result} />
      </Card>
      <Card
        title="Bid request (OpenRTB 2.6 style)"
        aside={
          <span className="text-xs text-slate-500">
            {contextual ? "Highlighted: fields added by page context" : "Control: domain and page only, no context"}
          </span>
        }
      >
        <JsonView value={data.bidRequest} highlights={contextual ? CONTEXT_PATHS : []} label={`${data.result.mode} bid request JSON`} />
      </Card>
    </div>
  );
}
