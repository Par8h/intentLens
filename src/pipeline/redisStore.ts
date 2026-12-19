import { ContextSignalSchema, SCHEMA_VERSION, type ContextSignal } from "@/core/contracts";
import type { RedisCredentials } from "@/lib/env";
import type { CacheStore } from "./cache";

export type RedisStoreOptions = RedisCredentials & {
  timeoutMs: number;
  keyPrefix: string;
  fetchImpl?: typeof fetch;
  onError?: (op: "get" | "set", why: string) => void;
};

/**
 * Upstash Redis over its REST API with plain fetch, so no SDK dependency.
 * It never throws: an error, a timeout or a value that fails the schema is a
 * miss, and the caller carries on as if the store were empty (D-020).
 */
export class UpstashRedisStore implements CacheStore {
  private readonly fetchImpl: typeof fetch;
  private readonly onError: (op: "get" | "set", why: string) => void;

  constructor(private readonly opts: RedisStoreOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.onError = opts.onError ?? ((op, why) => console.warn(`redis cache ${op} skipped: ${why}`));
  }

  /** The schema version is in the key, so labels from an older contract are never read back. */
  keyFor(key: string): string {
    return `${this.opts.keyPrefix}:v${SCHEMA_VERSION}:${key}`;
  }

  private async command(args: (string | number)[]): Promise<unknown> {
    const res = await this.fetchImpl(this.opts.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.opts.token}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(this.opts.timeoutMs),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    if (!res.ok || !json || json.error) throw new Error(json?.error ?? `HTTP ${res.status}`);
    return json.result;
  }

  async get(key: string): Promise<ContextSignal | undefined> {
    try {
      const raw = await this.command(["GET", this.keyFor(key)]);
      if (typeof raw !== "string") return undefined;
      const parsed = ContextSignalSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        this.onError("get", "stored value does not match the ContextSignal schema");
        return undefined;
      }
      return parsed.data;
    } catch (err) {
      this.onError("get", err instanceof Error ? err.message : "unknown error");
      return undefined;
    }
  }

  async set(key: string, value: ContextSignal, ttlSeconds: number): Promise<void> {
    try {
      await this.command(["SET", this.keyFor(key), JSON.stringify(value), "EX", ttlSeconds]);
    } catch (err) {
      this.onError("set", err instanceof Error ? err.message : "unknown error");
    }
  }
}

/**
 * Memory in front of a shared store: a warm instance answers from memory, a
 * cold one makes one remote read and keeps the answer locally.
 */
export class TieredStore implements CacheStore {
  constructor(
    private readonly local: CacheStore,
    private readonly remote: CacheStore,
  ) {}

  async get(key: string): Promise<ContextSignal | undefined> {
    const near = await this.local.get(key);
    if (near) return near;
    const far = await this.remote.get(key);
    // The remote TTL is unknown here; the signal's own TTL is the longest it may live.
    if (far) await this.local.set(key, far, far.ttlSeconds);
    return far;
  }

  async set(key: string, value: ContextSignal, ttlSeconds: number): Promise<void> {
    await Promise.all([this.local.set(key, value, ttlSeconds), this.remote.set(key, value, ttlSeconds)]);
  }
}
