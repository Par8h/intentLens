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

/** Small rates such as CTR need decimals: 0.00183 -> "0.18%". */
export function ratePct(n: number, digits = 2): string {
  return `${(n * 100).toFixed(digits)}%`;
}

/** Relative lift: 0.184 -> "+18.4%"; null (control was 0) -> "n/a". */
export function signedPct(n: number | null): string {
  if (n === null) return "n/a";
  const v = Math.round(n * 1000) / 10;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
}

/** A 95% interval as a readable range: [0.0015, 0.0021] -> "0.15% to 0.21%". */
export function ciRange(ci: [number, number], digits = 2): string {
  return `${ratePct(ci[0], digits)} to ${ratePct(ci[1], digits)}`;
}

export function count(n: number): string {
  return n.toLocaleString("en-US");
}
