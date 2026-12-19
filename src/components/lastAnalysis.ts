import { useMemo, useSyncExternalStore } from "react";
import { ContextSignalSchema, type ContextSignal } from "@/core/contracts";

// The browser keeps the last analyzed signal so the Auction screen can use it
// even when the next request lands on a serverless instance with a cold cache (D-010).
const KEY = "intentlens:lastSignal";

export function saveLastSignal(signal: ContextSignal): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(signal));
  } catch {
    // Storage can be full or disabled (private mode); the auction then uses samples only.
  }
}

function readRaw(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): ContextSignal | null {
  if (!raw) return null;
  try {
    const parsed = ContextSignalSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const noSubscription = () => () => {};

/** The stored signal, or null on the server and when nothing valid is stored. */
export function useLastSignal(): ContextSignal | null {
  const raw = useSyncExternalStore(noSubscription, readRaw, () => null);
  return useMemo(() => parse(raw), [raw]);
}
