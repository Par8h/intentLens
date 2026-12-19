import { navItems } from "./navItems";

type Props = { href: string; arrivesInPhase: number };

// Temporary body for screens that later phases build; keeps every nav link live.
export function PlaceholderPage({ href, arrivesInPhase }: Props) {
  const item = navItems.find((i) => i.href === href);
  if (!item) throw new Error(`No nav item for ${href}`);
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold text-slate-900">{item.label}</h1>
      <p className="text-slate-600">{item.summary}</p>
      <p className="inline-block rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
        This screen arrives in phase {arrivesInPhase} of the build plan.
      </p>
    </section>
  );
}
