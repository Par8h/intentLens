import type { Metadata } from "next";
import { Suspense } from "react";
import { Analyzer } from "@/components/analyze/Analyzer";
import { config } from "@/lib/config";
import { samplePages } from "@/pipeline/samples";

export const metadata: Metadata = { title: "Page analyzer" };

export default function Page() {
  const samples = samplePages.map(({ id, title, publisher, section }) => ({ id, title, publisher, section }));
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-slate-900">Page analyzer</h1>
        <p className="max-w-3xl text-slate-600">
          Reads a page and labels what it is about, what the reader is trying to do, and whether it is a safe place
          for a brand. This label is computed once per URL, ahead of time, and every auction on that page reads it.
        </p>
      </header>
      {/* useSearchParams needs a Suspense boundary under Cache Components (D-008). */}
      <Suspense>
        <Analyzer samples={samples} allowLiveFetch={config.app.allowLiveFetch} maxTextChars={config.app.maxTextChars} />
      </Suspense>
    </section>
  );
}
