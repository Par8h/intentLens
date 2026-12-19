import type { Metadata } from "next";
import Link from "next/link";
import { navItems } from "@/components/navItems";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Page not found</h1>
      <p className="text-slate-700">There is no screen at this address. These are the ones that exist:</p>
      <ul className="flex flex-wrap gap-2">
        {navItems.map((n) => (
          <li key={n.href}>
            <Link href={n.href} className="inline-block rounded-md border border-slate-300 px-3 py-1.5 text-sm text-accent hover:bg-slate-50">
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
