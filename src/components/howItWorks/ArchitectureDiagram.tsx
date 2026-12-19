type Box = { title: string; detail: string };

const offline: Box[] = [
  { title: "URL seen in the bid stream", detail: "New, or its label has expired" },
  { title: "Fetch and extract", detail: "SSRF guard, time and size limits, main text only" },
  { title: "Classify in tiers", detail: "Cache, then rules, then an LLM only where it pays" },
  { title: "Write the label", detail: "Keyed by normalised URL, expiry by section" },
];

const realtime: Box[] = [
  { title: "Bid request arrives", detail: "Page URL, slot, country; no user data" },
  { title: "One cache read", detail: "Label by normalised URL; a miss gets the domain fallback" },
  { title: "Enrich the request", detail: "Context segments, qualifying deals in imp.pmp" },
  { title: "Auction", detail: "Floors by category and intent, deals first, first price" },
];

function Lane({ name, when, boxes, tone }: { name: string; when: string; boxes: Box[]; tone: "offline" | "realtime" }) {
  const border = tone === "realtime" ? "border-accent" : "border-slate-300";
  return (
    <section aria-label={`${name} path`} className={`rounded-lg border-2 border-dashed ${border} p-3`}>
      <h3 className="font-semibold text-slate-900">{name}</h3>
      <p className="mb-3 text-xs text-slate-600">{when}</p>
      <ol className="space-y-0">
        {boxes.map((b, i) => (
          <li key={b.title}>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm">
              <p className="text-sm font-medium text-slate-900">{b.title}</p>
              <p className="text-xs text-slate-600">{b.detail}</p>
            </div>
            {i < boxes.length - 1 && (
              <div aria-hidden className="py-0.5 text-center text-slate-500">↓</div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Two worlds that share only the label store: the bid path never waits for a model. */
export function ArchitectureDiagram() {
  return (
    <figure className="space-y-3">
      <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
        <Lane name="Offline" when="Minutes to hours ahead, once per URL" boxes={offline} tone="offline" />
        <div className="flex flex-col items-center gap-1 text-center">
          <span aria-hidden className="hidden text-2xl text-slate-500 md:block">→</span>
          <span aria-hidden className="text-2xl text-slate-500 md:hidden">↓</span>
          <div className="rounded-md bg-accent-soft px-3 py-2 text-sm font-medium text-accent">Label store</div>
          <span className="max-w-[9rem] text-xs text-slate-600">the only thing both sides share</span>
          <span aria-hidden className="hidden text-2xl text-slate-500 md:block">→</span>
          <span aria-hidden className="text-2xl text-slate-500 md:hidden">↓</span>
        </div>
        <Lane name="Real time" when="Inside the bid's time limit, every impression" boxes={realtime} tone="realtime" />
      </div>
      <figcaption className="text-sm text-slate-600">
        A cache miss never blocks a bid: the impression goes out with a cautious domain-level label, and the URL is
        queued for the offline side.
      </figcaption>
    </figure>
  );
}
