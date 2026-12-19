import type { AppConfig } from "@/core/configSchemas";
import { redisCredentials, type Env } from "@/lib/env";
import { MemoryLruStore, type CacheStore } from "./cache";
import { TieredStore, UpstashRedisStore } from "./redisStore";

export type CacheKind = "memory" | "redis";

export function cacheKind(env: Env, app: Pick<AppConfig, "cache">): CacheKind {
  return redisCredentials(env, app.cache.remote.enabled) ? "redis" : "memory";
}

/** Memory alone, or memory in front of Upstash Redis when its credentials are set (D-020). */
export function buildSignalStore(env: Env, app: Pick<AppConfig, "cache">, fetchImpl?: typeof fetch): CacheStore {
  const memory = new MemoryLruStore(app.cache.maxEntries);
  const creds = redisCredentials(env, app.cache.remote.enabled);
  if (!creds) return memory;
  const { timeoutMs, keyPrefix } = app.cache.remote;
  return new TieredStore(memory, new UpstashRedisStore({ ...creds, timeoutMs, keyPrefix, fetchImpl }));
}
