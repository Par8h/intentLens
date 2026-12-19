import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiEnvelope, ContextSignalSchema, HealthSchema, SamplePageSchema } from "@/core/contracts";
import { makeSignal } from "./helpers";

const samplesDir = join(__dirname, "../../data/sample-pages");

describe("sample pages", () => {
  const files = readdirSync(samplesDir).filter((f) => f.endsWith(".json"));

  it("has the eight original samples", () => {
    expect(files).toHaveLength(8);
  });

  it.each(files)("%s matches SamplePageSchema and its file name", (file) => {
    const page = SamplePageSchema.parse(JSON.parse(readFileSync(join(samplesDir, file), "utf8")));
    expect(`${page.id}.json`).toBe(file);
  });
});

describe("ContextSignalSchema", () => {
  it("rejects out-of-range values", () => {
    const ok = makeSignal();
    expect(ContextSignalSchema.safeParse({ ...ok, categories: [] }).success).toBe(false);
    expect(ContextSignalSchema.safeParse({ ...ok, sentimentScore: 2 }).success).toBe(false);
    expect(ContextSignalSchema.safeParse({ ...ok, schemaVersion: 2 }).success).toBe(false);
    expect(ContextSignalSchema.safeParse({ ...ok, keywords: Array(13).fill("k") }).success).toBe(false);
  });
});

describe("apiEnvelope", () => {
  const schema = apiEnvelope(HealthSchema);

  it("accepts success and error shapes", () => {
    expect(schema.parse({ ok: true, data: { status: "up", llm: "off", cache: "memory", version: "0.1.0" } }).ok).toBe(true);
    expect(schema.parse({ ok: false, error: { code: "NOT_FOUND", message: "x" } }).ok).toBe(false);
  });

  it("rejects unknown error codes and mismatched data", () => {
    expect(schema.safeParse({ ok: false, error: { code: "TEAPOT", message: "x" } }).success).toBe(false);
    expect(schema.safeParse({ ok: true, data: { status: "down" } }).success).toBe(false);
  });
});
