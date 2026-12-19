import type { ReactNode } from "react";

/** One header style for every screen, so spacing and type stay consistent. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="space-y-2">
      <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">{title}</h1>
      {children && <div className="max-w-3xl space-y-2 text-slate-600">{children}</div>}
    </header>
  );
}
