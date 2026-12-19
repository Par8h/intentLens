import type { AnalyzeResponse } from "@/core/contracts";
import { ms, sourceLabel } from "../format";
import { Badge } from "../ui/primitives";

/** Which tier answered, how long it took and whether the cache served it: the cost story in one row. */
export function SourceBadges({ result }: { result: AnalyzeResponse }) {
  const { signal, cache, latencyMs } = result;
  const tone = signal.source === "llm" ? "accent" : "neutral";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone}>Source: {sourceLabel[signal.source]}</Badge>
        {signal.model && <Badge>Model: {signal.model}</Badge>}
        <Badge>Response: {ms(latencyMs)}</Badge>
        {cache === "miss" && <Badge>Classified in {ms(signal.latencyMs)}</Badge>}
        <Badge tone={cache === "hit" ? "good" : "neutral"}>Cache {cache}</Badge>
      </div>
      {signal.fallbackReason && (
        <p className="text-xs text-slate-500">
          AI tier not used: {signal.fallbackReason}. The built-in classifier answered instead.
        </p>
      )}
    </div>
  );
}
