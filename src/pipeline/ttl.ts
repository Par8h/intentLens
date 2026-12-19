import type { AppConfig } from "@/core/configSchemas";

/** Cache lifetime: the publisher section first, then the page's top tier1, then `default` (D-010). */
export function ttlSecondsFor(app: AppConfig, section: string | undefined, topTier1: string): number {
  const table = app.cache.ttlSecondsBySection;
  return (section !== undefined ? table[section] : undefined) ?? table[topTier1] ?? table.default;
}
