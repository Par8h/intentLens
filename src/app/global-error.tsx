"use client";

import "./globals.css";

// Last resort when the root layout itself fails: it must render its own <html>.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="font-sans">
        <main className="mx-auto max-w-xl space-y-4 p-8">
          <h1 className="text-xl font-semibold text-slate-900">IntentLens could not load</h1>
          <p className="text-slate-700">Something went wrong while loading the app. Try again, or reload the page in a moment.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white">
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
