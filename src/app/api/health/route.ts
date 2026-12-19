import { connection } from "next/server";
import { HealthSchema } from "@/core/contracts";
import { config } from "@/lib/config";
import { appVersion, configuredProvider, getEnv } from "@/lib/env";
import { fail, ok } from "@/lib/http";
import { cacheKind } from "@/pipeline/signalStore";

// No `runtime` export: Cache Components requires (and defaults to) Node.js and
// rejects the segment config. See docs/DECISIONS.md D-008.

export async function GET(): Promise<Response> {
  // Without this the handler would be prerendered at build time and report the
  // build's environment rather than the running one.
  await connection();
  try {
    const env = getEnv();
    return ok(HealthSchema, {
      status: "up",
      llm: configuredProvider(env, config.app.llmEnabled) ? "configured" : "off",
      cache: cacheKind(env, config.app),
      version: appVersion(env),
    });
  } catch {
    return fail("INTERNAL", "Health check failed");
  }
}
