import { parseModelJson } from "./http";
import type { GenerateOptions, LlmProvider } from "./types";

export type MockCall = { prompt: string; options: GenerateOptions };

/**
 * Test double: `respond` returns the model's raw text (or throws) for each
 * call. Parsing goes through the same path as the real providers.
 */
export function mockProvider(respond: (call: MockCall) => string | Promise<string>, model = "mock-model") {
  const calls: MockCall[] = [];
  const provider: LlmProvider & { calls: MockCall[] } = {
    name: "mock",
    model,
    calls,
    async generateJson(prompt, schema, options) {
      const call = { prompt, options };
      calls.push(call);
      return parseModelJson(await respond(call), schema);
    },
  };
  return provider;
}
