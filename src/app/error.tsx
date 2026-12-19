"use client";

import Link from "next/link";
import { useEffect } from "react";

// Catches a crash in any page below the root layout, so the nav and footer stay
// usable and the visitor gets a way forward instead of a blank screen.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-6">
      <h1 className="text-xl font-semibold text-slate-900">This screen hit a problem</h1>
      <p className="text-slate-700">
        Something went wrong while showing this page. Your other screens are fine. Try again, or start from the
        overview.
      </p>
      {error.digest && <p className="text-xs text-slate-500">Reference: {error.digest}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90">
          Try again
        </button>
        <Link href="/" className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
          Go to the overview
        </Link>
      </div>
    </section>
  );
}
