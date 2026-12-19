import type { ContextSignal } from "@/core/contracts";

/**
 * Async so a shared store (Upstash Redis) can replace the in-memory one
 * without touching callers: serverless instances do not share memory.
 */
export interface CacheStore {
  get(key: string): Promise<ContextSignal | undefined>;
  set(key: string, value: ContextSignal, ttlSeconds: number): Promise<void>;
}

type Entry = { value: ContextSignal; expiresAt: number };

/** Least-recently-used map with a per-entry TTL. Map keeps insertion order, which is the LRU order. */
export class MemoryLruStore implements CacheStore {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now,
  ) {}

  async get(key: string): Promise<ContextSignal | undefined> {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  async set(key: string, value: ContextSignal, ttlSeconds: number): Promise<void> {
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
