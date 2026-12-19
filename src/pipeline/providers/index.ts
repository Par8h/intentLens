import { configuredProvider, type Env } from "@/lib/env";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import type { LlmProvider } from "./types";

export type { LlmProvider } from "./types";

/** The provider env and config allow, or null when the LLM tier is off or incomplete. */
export function providerFromEnv(env: Env, llmEnabled: boolean): LlmProvider | null {
  switch (configuredProvider(env, llmEnabled)) {
    case "gemini":
      return geminiProvider(env.GEMINI_API_KEY!, env.GEMINI_MODEL!);
    case "anthropic":
      return anthropicProvider(env.ANTHROPIC_API_KEY!, env.ANTHROPIC_MODEL!);
    default:
      return null;
  }
}
