import type { IntentStage, SignalSource, SuitabilityTier } from "@/core/contracts";

// Pure display helpers, kept out of components so they can be unit-tested in node.

export const intentLabel: Record<IntentStage, string> = {
  none: "No intent",
  inspiration: "Inspiration",
  research: "Research",
  comparison: "Comparison",
  purchase_ready: "Purchase-ready",
};

export const suitabilityLabel: Record<SuitabilityTier, string> = {
  low_risk: "Low risk",
  medium_risk: "Medium risk",
  high_risk: "High risk",
  blocked: "Blocked",
};

export type Tone = "neutral" | "accent" | "good" | "warn" | "bad";

export const suitabilityTone: Record<SuitabilityTier, Tone> = {
  low_risk: "good",
  medium_risk: "warn",
  high_risk: "bad",
  blocked: "bad",
};

export const sourceLabel: Record<SignalSource, string> = {
  fixture: "Pre-computed fixture",
  heuristic: "Built-in classifier",
  llm: "AI model",
  domain_fallback: "Domain fallback",
};

export function money(n: number | null | undefined): string {
  return n === null || n === undefined ? "n/a" : `$${n.toFixed(2)}`;
}

export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function ms(n: number): string {
  return n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`;
}

/** "+$3.79" / "-$0.20" / "$0.00": the change in clearing price between two runs. */
export function moneyDelta(a: number | null, b: number | null): string | null {
  if (a === null || b === null) return null;
  const d = a - b;
  if (Math.abs(d) < 0.005) return "$0.00";
  return `${d > 0 ? "+" : "-"}$${Math.abs(d).toFixed(2)}`;
}
