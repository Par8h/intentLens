import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Blank means unset (lib/env.ts): tests never reach a real shared cache, even if a developer's shell has credentials.
    env: { UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "", KV_REST_API_URL: "", KV_REST_API_TOKEN: "" },
    coverage: {
      provider: "v8",
      include: ["src/core/**/*.ts"],
      reporter: ["text", "text-summary"],
      // PLAN.md Phase 1: src/core coverage must stay above 85%.
      thresholds: { lines: 85, statements: 85, functions: 85, branches: 85 },
    },
  },
});
