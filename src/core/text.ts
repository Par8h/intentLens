// Shared text helpers for classifiers and targeting. Matching is on word
// boundaries so "sale" does not fire inside "wholesale" (D-010), with an
// optional plural suffix so "stay" still finds "stays".

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Lowercase and collapse whitespace so phrase matching is predictable. */
export function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function phraseRegExp(phrase: string, flags: string): RegExp | null {
  // Padded cues like " vs " express "whole word" intent; boundaries already do that.
  const p = normalizeText(phrase);
  if (p === "") return null;
  return new RegExp(`(?<![a-z0-9])${escapeRegExp(p)}(?:e?s)?(?![a-z0-9])`, flags);
}

/** True when `phrase` (or its plural) appears in `text` as whole words. Expects `text` already normalised. */
export function containsPhrase(text: string, phrase: string): boolean {
  return phraseRegExp(phrase, "")?.test(text) ?? false;
}

/** Number of whole-word occurrences of `phrase` in normalised `text`. */
export function countPhrase(text: string, phrase: string): number {
  const re = phraseRegExp(phrase, "g");
  return re ? (text.match(re)?.length ?? 0) : 0;
}

export function round(value: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 32-bit FNV-1a as 8 uppercase hex chars. Pure TS so `src/core` needs no node:crypto. */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}
