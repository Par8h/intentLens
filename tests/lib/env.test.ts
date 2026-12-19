import { describe, expect, it } from "vitest";
import { appVersion, configuredProvider, getEnv } from "@/lib/env";

describe("env", () => {
  it("works with no variables set", () => {
    const env = getEnv({});
    expect(env.LLM_PROVIDER).toBe("off");
    expect(configuredProvider(env, true)).toBeNull();
    expect(appVersion(env)).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("treats blank values as unset", () => {
    const env = getEnv({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "  ", GEMINI_MODEL: "" });
    expect(configuredProvider(env, true)).toBeNull();
  });

  it("is configured only when provider, key and model are all set", () => {
    const gemini = getEnv({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "m" });
    expect(configuredProvider(gemini, true)).toBe("gemini");
    const anthropic = getEnv({ LLM_PROVIDER: "Anthropic", ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "m" });
    expect(configuredProvider(anthropic, true)).toBe("anthropic");
    const keyForOtherProvider = getEnv({ LLM_PROVIDER: "gemini", ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "m" });
    expect(configuredProvider(keyForOtherProvider, true)).toBeNull();
  });

  it("respects the llmEnabled flag in app.json", () => {
    const env = getEnv({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "m" });
    expect(configuredProvider(env, false)).toBeNull();
  });

  it("turns an unknown provider off instead of crashing", () => {
    expect(getEnv({ LLM_PROVIDER: "openai" }).LLM_PROVIDER).toBe("off");
  });

  it("uses APP_VERSION when set", () => {
    expect(appVersion(getEnv({ APP_VERSION: "9.9.9" }))).toBe("9.9.9");
  });
});

describe("redisCredentials", () => {
  it("is null with nothing set, a missing token, plain http or remote disabled", async () => {
    const { getEnv, redisCredentials } = await import("@/lib/env");
    expect(redisCredentials(getEnv({}), true)).toBeNull();
    expect(redisCredentials(getEnv({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }), true)).toBeNull();
    expect(redisCredentials(getEnv({ UPSTASH_REDIS_REST_URL: "http://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }), true)).toBeNull();
    expect(redisCredentials(getEnv({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }), false)).toBeNull();
  });

  it("accepts Upstash names first, then Vercel KV names, trimming a trailing slash", async () => {
    const { getEnv, redisCredentials } = await import("@/lib/env");
    expect(redisCredentials(getEnv({ KV_REST_API_URL: "https://kv.io/", KV_REST_API_TOKEN: "k" }), true)).toEqual({ url: "https://kv.io", token: "k" });
    expect(
      redisCredentials(
        getEnv({ UPSTASH_REDIS_REST_URL: "https://u.io", UPSTASH_REDIS_REST_TOKEN: "u", KV_REST_API_URL: "https://kv.io", KV_REST_API_TOKEN: "k" }),
        true,
      ),
    ).toEqual({ url: "https://u.io", token: "u" });
  });
});
