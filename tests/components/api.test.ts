import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { platformError, postJson } from "@/components/api";

const Schema = z.object({ n: z.number() });

function reply(body: string, status: number) {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(body, { status, headers: { "content-type": "text/plain" } })));
}

describe("postJson", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns data from a valid envelope", async () => {
    reply(JSON.stringify({ ok: true, data: { n: 1 } }), 200);
    expect(await postJson("/x", {}, Schema)).toEqual({ ok: true, data: { n: 1 } });
  });

  it("passes the app's own error through", async () => {
    reply(JSON.stringify({ ok: false, error: { code: "BAD_INPUT", message: "nope" } }), 400);
    expect(await postJson("/x", {}, Schema)).toEqual({ ok: false, error: { code: "BAD_INPUT", message: "nope" } });
  });

  it("explains a platform timeout page instead of a parser error", async () => {
    reply("<html>An error occurred with your deployment. FUNCTION_INVOCATION_TIMEOUT</html>", 504);
    const r = await postJson("/x", {}, Schema);
    expect(r.ok === false && r.error.message).toMatch(/took too long/);
  });

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const r = await postJson("/x", {}, Schema);
    expect(r.ok === false && r.error.message).toMatch(/Network error/);
  });

  it("flags a successful reply that does not match the schema", async () => {
    reply(JSON.stringify({ ok: true, data: { n: "one" } }), 200);
    const r = await postJson("/x", {}, Schema);
    expect(r.ok === false && r.error.message).toMatch(/unexpected reply/);
  });
});

describe("platformError", () => {
  it.each([
    [504, "INTERNAL", /took too long/],
    [408, "INTERNAL", /took too long/],
    [413, "BAD_INPUT", /too large/],
    [429, "RATE_LIMITED", /Wait a minute/],
    [404, "NOT_FOUND", /not available/],
    [502, "INTERNAL", /HTTP 502/],
  ] as const)("maps HTTP %i", (status, code, message) => {
    const r = platformError(status);
    expect(r.error.code).toBe(code);
    expect(r.error.message).toMatch(message);
  });
});
