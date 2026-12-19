"use client";

import { useEffect, useState } from "react";
import { apiEnvelope, HealthSchema } from "@/core/contracts";

const Envelope = apiEnvelope(HealthSchema);

/**
 * Asks the running server whether an LLM is configured. Pages are prerendered,
 * so reading env during render would freeze the build's answer (D-008).
 */
export function DemoBanner() {
  const [llmOff, setLlmOff] = useState(false);

  useEffect(() => {
    let stale = false;
    fetch("/api/health")
      .then((r) => r.json())
      .then((body: unknown) => {
        const parsed = Envelope.safeParse(body);
        if (!stale && parsed.success && parsed.data.ok) setLlmOff(parsed.data.data.llm === "off");
      })
      .catch(() => {
        // No banner when the health check itself fails; the screens explain their own errors.
      });
    return () => {
      stale = true;
    };
  }, []);

  if (!llmOff) return null;
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50">
      <p className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-900">
        Live AI labels off: using built-in classifier and pre-computed samples
      </p>
    </div>
  );
}
