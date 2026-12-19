import { z } from "zod";
import pkg from "../../package.json";

// Blank values in .env files arrive as "" and mean "not set".
const optionalString = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().trim().optional(),
);

// Every variable is optional and a bad value never stops the app: an unknown
// provider name simply turns the LLM tier off.
const EnvSchema = z.object({
  LLM_PROVIDER: z
    .preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.enum(["gemini", "anthropic", "off"]))
    .catch("off"),
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: optionalString,
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_MODEL: optionalString,
  APP_VERSION: optionalString,
});

export type Env = z.infer<typeof EnvSchema>;
export type LlmProviderName = "gemini" | "anthropic";

// Read on each call rather than at import so tests and request handlers see
// the current environment.
export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  return EnvSchema.parse(source);
}

/** The provider the LLM tier may use, or null when it is off or incomplete. */
export function configuredProvider(env: Env, llmEnabled: boolean): LlmProviderName | null {
  if (!llmEnabled) return null;
  if (env.LLM_PROVIDER === "gemini" && env.GEMINI_API_KEY && env.GEMINI_MODEL) return "gemini";
  if (env.LLM_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL) return "anthropic";
  return null;
}

export function appVersion(env: Env): string {
  return env.APP_VERSION ?? pkg.version;
}
