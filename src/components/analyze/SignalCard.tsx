import type { ContextSignal } from "@/core/contracts";
import { intentLabel, pct, suitabilityLabel, suitabilityTone } from "../format";
import { Badge, Card, Meter } from "../ui/primitives";

function Categories({ signal }: { signal: ContextSignal }) {
  return (
    <Card title="Categories">
      <ul className="space-y-3">
        {signal.categories.map((c) => (
          <li key={c.id}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-slate-900">
                {c.name} <span className="font-mono text-xs text-slate-500">{c.id}</span>
              </span>
              <span className="tabular-nums text-slate-600">{pct(c.confidence)}</span>
            </div>
            <Meter value={c.confidence} label={`${c.name} confidence`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Intent({ signal }: { signal: ContextSignal }) {
  const { stage, confidence, rationale } = signal.intent;
  return (
    <Card title="Reader intent">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">{intentLabel[stage]}</Badge>
        <span className="text-sm text-slate-500">confidence {pct(confidence)}</span>
      </div>
      <p className="mt-2 text-sm text-slate-700">{rationale}</p>
    </Card>
  );
}

function Suitability({ signal }: { signal: ContextSignal }) {
  const { tier, flags, rationale } = signal.suitability;
  return (
    <Card title="Brand suitability">
      <Badge tone={suitabilityTone[tier]}>{suitabilityLabel[tier]}</Badge>
      <p className="mt-2 text-sm text-slate-700">{rationale}</p>
      {flags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Suitability flags">
          {flags.map((f) => (
            <li key={f}>
              <Badge>{f}</Badge>
            </li>
          ))}
        </ul>
      )}
      {signal.sensitive.isSensitive && (
        <p className="mt-2 text-xs text-slate-500">
          Sensitive topic: {signal.sensitive.categories.join(", ") || "yes"}. Flagged for brands to avoid; never used to profile people.
        </p>
      )}
    </Card>
  );
}

function ToneAndQuality({ signal }: { signal: ContextSignal }) {
  const tone = signal.sentiment === "positive" ? "good" : signal.sentiment === "negative" ? "bad" : "neutral";
  return (
    <Card title="Tone and quality">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-500">Sentiment</span>
        <Badge tone={tone}>{signal.sentiment}</Badge>
        <span className="tabular-nums text-slate-500">({signal.sentimentScore.toFixed(2)})</span>
      </div>
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-sm">
          <span className="text-slate-500">Quality score</span>
          <span className="tabular-nums font-medium text-slate-900">{Math.round(signal.quality.score)} / 100</span>
        </div>
        <Meter value={signal.quality.score} max={100} label="Quality score" />
        {signal.quality.signals.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">{signal.quality.signals.join(" · ")}</p>
        )}
      </div>
    </Card>
  );
}

function Terms({ signal }: { signal: ContextSignal }) {
  return (
    <Card title="Entities and keywords">
      {signal.entities.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Entities">
          {signal.entities.map((e) => (
            <li key={`${e.type}:${e.name}`}>
              <Badge title={e.type}>
                {e.name} <span className="text-slate-500">{e.type}</span>
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No named entities found.</p>
      )}
      <p className="mt-3 text-sm text-slate-700">
        <span className="text-slate-500">Keywords: </span>
        {signal.keywords.length > 0 ? signal.keywords.join(", ") : "none"}
      </p>
    </Card>
  );
}

export function SignalCard({ signal }: { signal: ContextSignal }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{signal.title || signal.domain}</h2>
        <p className="mt-1 text-sm text-slate-500">{signal.domain}</p>
        <p className="mt-2 text-slate-700">{signal.summary}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Intent signal={signal} />
        <Suitability signal={signal} />
        <Categories signal={signal} />
        <ToneAndQuality signal={signal} />
      </div>
      <Terms signal={signal} />
    </div>
  );
}
