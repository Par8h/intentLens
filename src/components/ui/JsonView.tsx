import { jsonLines } from "../jsonLines";

type Props = { value: unknown; highlights?: string[]; label: string };

/** Pretty JSON with chosen subtrees highlighted, e.g. the context fields of a bid request. */
export function JsonView({ value, highlights = [], label }: Props) {
  const lines = jsonLines(value, highlights);
  return (
    <pre aria-label={label} className="max-h-[32rem] overflow-auto rounded-md border border-slate-200 bg-slate-50 py-2 font-mono text-xs leading-5">
      {lines.map((l, i) => (
        <div
          key={i}
          className={l.highlight ? "border-l-2 border-accent bg-accent-soft pr-3 text-slate-900" : "border-l-2 border-transparent pr-3 text-slate-600"}
          style={{ paddingLeft: `${0.75 + l.depth}rem` }}
        >
          {l.text}
        </div>
      ))}
    </pre>
  );
}
