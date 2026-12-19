import { z } from "zod";

// Shared schemas. Phase 1 completes this file with every schema in
// docs/DATA_CONTRACTS.md; Phase 0 needs only the enums config validation uses.

export const IntentStageSchema = z.enum([
  "none",
  "inspiration",
  "research",
  "comparison",
  "purchase_ready",
]);
export type IntentStage = z.infer<typeof IntentStageSchema>;

export const SuitabilityTierSchema = z.enum([
  "low_risk",
  "medium_risk",
  "high_risk",
  "blocked",
]);
export type SuitabilityTier = z.infer<typeof SuitabilityTierSchema>;

export const SentimentSchema = z.enum(["positive", "neutral", "negative"]);
export type Sentiment = z.infer<typeof SentimentSchema>;

export const SignalSourceSchema = z.enum([
  "fixture",
  "heuristic",
  "llm",
  "domain_fallback",
]);
export type SignalSource = z.infer<typeof SignalSourceSchema>;

export const AuctionModeSchema = z.enum(["contextual", "control"]);
export type AuctionMode = z.infer<typeof AuctionModeSchema>;

export const ErrorCodeSchema = z.enum([
  "BAD_INPUT",
  "FETCH_FAILED",
  "RATE_LIMITED",
  "NOT_FOUND",
  "INTERNAL",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const HealthSchema = z.object({
  status: z.literal("up"),
  llm: z.enum(["configured", "off"]),
  version: z.string().min(1),
});
export type Health = z.infer<typeof HealthSchema>;
