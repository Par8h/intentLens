import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { anthropicProvider } from "@/pipeline/providers/anthropic";
import { geminiProvider } from "@/pipeline/providers/gemini";
import { providerFromEnv } from "@/pipeline/providers";
import { mockProvider } from "@/pipeline/providers/mock";

const Schema = z.object({ answer: z.string() });
const opts = { timeoutMs: 1000, maxOutputTokens: 500, effort: "low" as const, jsonSchema: { type: "object" } };

function stubFetch(body: unknown, status = 200) {
  // Typed parameters so tests can read mock.calls[i] as [url, init].
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    void url;
    void init;
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("anthropicProvider", () => {
  it("sends a Messages request with structured output and reads the text block", async () => {
    const fn = stubFetch({
      stop_reason: "end_turn",
      content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"answer":"yes"}' }],
    });
    const out = await anthropicProvider("sk-test", "claude-test").generateJson("hi", Schema, opts);
    expect(out).toEqual({ answer: "yes" });
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("sk-test");
    expect(headers["anthropic-version"]).toBe("2026-10-21");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ model: "claude-test", max_tokens: 500, output_config: { format: { type: "json_schema" }, effort: "low" } });
    expect(body).not.toHaveProperty("temperature");
  });

  it("leaves effort out when config sets it to null", async () => {
    const fn = stubFetch({ stop_reason: "end_turn", content: [{ type: "text", text: '{"answer":"y"}' }] });
    await anthropicProvider("k", "m").generateJson("hi", Schema, { ...opts, effort: null });
    expect(JSON.parse(String(fn.mock.calls[0][1]?.body)).output_config).not.toHaveProperty("effort");
  });

  it.each([
    [{ stop_reason: "refusal", content: [] }, 200, "refused"],
    [{ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }, 200, "truncated"],
    [{ stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] }, 200, "bad_json"],
    [{ stop_reason: "end_turn", content: [{ type: "text", text: '{"other":1}' }] }, 200, "bad_shape"],
    [{ error: {} }, 429, "quota"],
    [{ error: {} }, 500, "http"],
  ])("maps failures to LlmError kinds (%#)", async (body, status, kind) => {
    stubFetch(body, status);
    await expect(anthropicProvider("k", "m").generateJson("hi", Schema, opts)).rejects.toMatchObject({ kind });
  });

  it("reports a timeout", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(Object.assign(new Error("t"), { name: "TimeoutError" }))));
    await expect(anthropicProvider("k", "m").generateJson("hi", Schema, opts)).rejects.toMatchObject({ kind: "timeout" });
  });
});

describe("geminiProvider", () => {
  it("sends an Interactions request with a JSON schema and keeps the key out of the URL", async () => {
    const fn = stubFetch({
      status: "completed",
      steps: [
        { type: "thought", signature: "x" },
        { type: "model_output", content: [{ type: "text", text: '{"answer":' }, { type: "text", text: '"ok"}' }] },
      ],
    });
    const provider = geminiProvider("g-key", "models/gemini-test");
    expect(provider.model).toBe("gemini-test");
    expect(await provider.generateJson("hi", Schema, opts)).toEqual({ answer: "ok" });
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(url).not.toContain("g-key");
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("g-key");
    expect(headers["Api-Revision"]).toBe("2026-05-20");
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "gemini-test",
      input: "hi",
      store: false,
      response_format: { type: "text", mime_type: "application/json", schema: { type: "object" } },
      generation_config: { max_output_tokens: 500 },
    });
  });

  it.each([
    [{ status: "incomplete", steps: [] }, "truncated"],
    [{ status: "failed", errors: [{ message: "blocked" }] }, "refused"],
    [{ status: "completed", steps: [{ type: "thought" }] }, "bad_shape"],
    [{ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "nope" }] }] }, "bad_json"],
  ])("maps unusable answers to LlmError kinds (%#)", async (body, kind) => {
    stubFetch(body);
    await expect(geminiProvider("k", "m").generateJson("hi", Schema, opts)).rejects.toMatchObject({ kind });
  });

  it("puts the provider's error message in the failure, e.g. a retired model", async () => {
    stubFetch({ error: { message: "This model is no longer available to new users.", code: "not_found" } }, 404);
    await expect(geminiProvider("k", "old-model").generateJson("hi", Schema, opts)).rejects.toMatchObject({
      kind: "http",
      message: "provider returned HTTP 404: This model is no longer available to new users.",
    });
  });
});

describe("providerFromEnv", () => {
  it("returns nothing unless provider, key and model are all set and the tier is enabled", () => {
    expect(providerFromEnv(getEnv({}), true)).toBeNull();
    expect(providerFromEnv(getEnv({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "k" }), true)).toBeNull();
    const full = { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "m" };
    expect(providerFromEnv(getEnv(full), false)).toBeNull();
    expect(providerFromEnv(getEnv(full), true)?.name).toBe("anthropic");
    expect(providerFromEnv(getEnv({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "g" }), true)?.model).toBe("g");
  });
});

describe("mockProvider", () => {
  it("records calls and parses like a real provider, including fenced JSON", async () => {
    const mock = mockProvider(() => '```json\n{"answer":"fenced"}\n```');
    expect(await mock.generateJson("p", Schema, opts)).toEqual({ answer: "fenced" });
    expect(mock.calls[0].prompt).toBe("p");
  });
});
