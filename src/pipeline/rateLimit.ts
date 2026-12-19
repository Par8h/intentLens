export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Fixed window per key (D-010): at most `max` hits per `windowSeconds`. In
 * memory, so each serverless instance counts on its own; that is enough to
 * keep a demo inside free LLM quotas, not to stop a determined abuser.
 */
export class FixedWindowLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly max: number,
    private readonly windowSeconds: number,
    private readonly now: () => number = Date.now,
  ) {}

  hit(key: string): RateDecision {
    const t = this.now();
    const windowMs = this.windowSeconds * 1000;
    this.prune(t, windowMs);
    const w = this.windows.get(key);
    if (!w || t - w.start >= windowMs) {
      this.windows.set(key, { start: t, count: 1 });
      return { allowed: true };
    }
    if (w.count >= this.max) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((w.start + windowMs - t) / 1000)) };
    }
    w.count++;
    return { allowed: true };
  }

  get size(): number {
    return this.windows.size;
  }

  // Expired windows are dropped so the map cannot grow without bound.
  private prune(t: number, windowMs: number): void {
    for (const [key, w] of this.windows) {
      if (t - w.start >= windowMs) this.windows.delete(key);
    }
  }
}

/** The caller's IP as the platform reports it (Vercel sets x-forwarded-for). */
export function clientIpFrom(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
