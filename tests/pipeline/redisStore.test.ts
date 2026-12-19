import { describe, expect, it, vi } from "vitest";
import { MemoryLruStore } from "@/pipeline/cache";
import { TieredStore, UpstashRedisStore } from "@/pipeline/redisStore";
import { buildSignalStore, cacheKind } from "@/pipeline/signalStore";
import { getEnv } from "@/lib/env";
import { makeSignal } from "../core/helpers";
import { config } from "./helpers";

type Call = { url: string; init: RequestInit; args: unknown[] };

/** A fake Upstash REST endpoint backed by a Map; `fail` makes it misbehave. */
function fakeUpstash(fail?: "http" | "error" | "throw" | "garbage") {
  const data = new Map<string, string>();
  const calls: Call[] = [];
  const impl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const args = JSON.parse(String(init?.body)) as unknown[];
    calls.push({ url: String(url), init: init ?? {}, args });
    if (fail === "throw") throw new Error("network down");
    if (fail === "http") return new Response("bad gateway", { status: 502 });
    if (fail === "error") return Response.json({ error: "WRONGPASS invalid token" }, { status: 401 });
    if (fail === "garbage") return Response.json({ result: "{not json" });
    const [cmd, key, value] = args as string[];
    if (cmd === "SET") data.set(key, value);
    return Response.json({ result: cmd === "GET" ? (data.get(key) ?? null) : "OK" });
  });
  return { impl: impl as unknown as typeof fetch, calls, data };
}

function store(fake: ReturnType<typeof fakeUpstash>, onError = vi.fn()) {
  return {
    onError,
    redis: new UpstashRedisStore({ url: "https://x.upstash.io", token: "t", timeoutMs: 300, keyPrefix: "intentlens", fetchImpl: fake.impl, onError }),
  };
}

describe("UpstashRedisStore", () => {
  it("round-trips a signal with a versioned key, bearer token and TTL", async () => {
    const fake = fakeUpstash();
    const { redis } = store(fake);
    const signal = makeSignal();
    await redis.set("https://a.com/x", signal, 900);
    expect(fake.calls[0].args).toEqual(["SET", "intentlens:v1:https://a.com/x", JSON.stringify(signal), "EX", 900]);
    expect((fake.calls[0].init.headers as Record<string, string>).authorization).toBe("Bearer t");
    expect(await redis.get("https://a.com/x")).toEqual(signal);
    expect(await redis.get("https://a.com/missing")).toBeUndefined();
  });

  it.each(["http", "error", "throw", "garbage"] as const)("treats a %s failure as a miss and never throws", async (mode) => {
    const fake = fakeUpstash(mode);
    const { redis, onError } = store(fake);
    await expect(redis.set("k", makeSignal(), 60)).resolves.toBeUndefined();
    await expect(redis.get("k")).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalled();
  });

  it("ignores a stored value that fails the ContextSignal schema", async () => {
    const fake = fakeUpstash();
    const { redis, onError } = store(fake);
    fake.data.set(redis.keyFor("k"), JSON.stringify({ schemaVersion: 0, title: "old" }));
    expect(await redis.get("k")).toBeUndefined();
    expect(onError).toHaveBeenCalledWith("get", expect.stringMatching(/schema/));
  });

  it("gives up after the timeout", async () => {
    const hang = ((_u: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    const onError = vi.fn();
    const redis = new UpstashRedisStore({ url: "https://x.upstash.io", token: "t", timeoutMs: 20, keyPrefix: "p", fetchImpl: hang, onError });
    expect(await redis.get("k")).toBeUndefined();
    expect(onError).toHaveBeenCalledWith("get", expect.any(String));
  });
});

describe("TieredStore", () => {
  it("reads memory first, fills memory from a remote hit, and writes both", async () => {
    const fake = fakeUpstash();
    const { redis } = store(fake);
    const signal = makeSignal();
    await redis.set("k", signal, 60);

    const local = new MemoryLruStore(10);
    const tiered = new TieredStore(local, redis);
    expect(await tiered.get("k")).toEqual(signal);
    expect(await local.get("k")).toEqual(signal);
    const remoteGets = fake.calls.filter((c) => c.args[0] === "GET").length;
    await tiered.get("k");
    expect(fake.calls.filter((c) => c.args[0] === "GET").length).toBe(remoteGets);

    await tiered.set("k2", signal, 30);
    expect(await local.get("k2")).toEqual(signal);
    expect(fake.data.has(redis.keyFor("k2"))).toBe(true);
  });

  it("still serves from memory when the remote store is down", async () => {
    const { redis } = store(fakeUpstash("throw"));
    const tiered = new TieredStore(new MemoryLruStore(10), redis);
    await tiered.set("k", makeSignal(), 60);
    expect(await tiered.get("k")).toEqual(makeSignal());
  });
});

describe("buildSignalStore", () => {
  const creds = { UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" };

  it("is memory only with no credentials", () => {
    expect(buildSignalStore(getEnv({}), config.app)).toBeInstanceOf(MemoryLruStore);
    expect(cacheKind(getEnv({}), config.app)).toBe("memory");
  });

  it("puts memory in front of Redis when credentials are set", async () => {
    const fake = fakeUpstash();
    const s = buildSignalStore(getEnv(creds), config.app, fake.impl);
    expect(s).toBeInstanceOf(TieredStore);
    expect(cacheKind(getEnv(creds), config.app)).toBe("redis");
    await s.set("k", makeSignal(), 60);
    expect(fake.calls[0].url).toBe("https://x.upstash.io");
  });

  it("stays memory only when remote is disabled in app.json", () => {
    const off = { cache: { ...config.app.cache, remote: { ...config.app.cache.remote, enabled: false } } };
    expect(buildSignalStore(getEnv(creds), off)).toBeInstanceOf(MemoryLruStore);
  });
});
