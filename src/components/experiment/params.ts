export type RunLimits = { defaultImpressions: number; defaultSeed: number; minImpressions: number; maxImpressions: number };
export type RunParams = { impressions: number; seed: number };

const MAX_SEED = 4294967295;

function wholeNumber(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** Reads N and seed from the URL (so a reload reruns the same simulation); bad values fall back to the defaults. */
export function readRunParams(get: (key: string) => string | null, limits: RunLimits): RunParams {
  const n = wholeNumber(get("n"));
  const seed = wholeNumber(get("seed"));
  return {
    impressions: n !== null && n >= limits.minImpressions && n <= limits.maxImpressions ? n : limits.defaultImpressions,
    seed: seed !== null && seed <= MAX_SEED ? seed : limits.defaultSeed,
  };
}

/** Form check before a run; null when fine, else a message for the user. */
export function runParamsProblem(nText: string, seedText: string, limits: RunLimits): string | null {
  const n = wholeNumber(nText);
  if (n === null || n < limits.minImpressions || n > limits.maxImpressions) {
    return `Impressions must be a whole number from ${limits.minImpressions.toLocaleString("en-US")} to ${limits.maxImpressions.toLocaleString("en-US")}.`;
  }
  const seed = wholeNumber(seedText);
  if (seed === null || seed > MAX_SEED) return `Seed must be a whole number from 0 to ${MAX_SEED}.`;
  return null;
}
