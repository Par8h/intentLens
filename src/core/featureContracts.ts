import { z } from "zod";
import {
  AnalyzeRequestSchema,
  AuctionResponseSchema,
  ContextSignalSchema,
  DealRulesSchema,
  ExperimentResultSchema,
  IntentStageSchema,
  SCHEMA_VERSION,
  SuitabilityTierSchema,
} from "./contracts";

// Contracts for the post-MVP features (run export, classifier comparison,
// similar pages). Kept apart from contracts.ts so each file stays small; none
// of them changes ContextSignal, so SCHEMA_VERSION and the fixtures stay put.
// docs/DATA_CONTRACTS.md must match this file.

const iso3 = z.string().regex(/^[A-Z]{3}$/);

// ---------- Run export ----------

// Body of POST /api/export. The browser sends back the signal it analyzed
// (D-010); impressions and seed default to experiment.json.
export const ExportRequestSchema = z.strictObject({
  signal: ContextSignalSchema,
  geo: iso3.optional(),
  impressions: z.number().int().positive().optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

export const EXPORT_VERSION = 1;

export const RunExportSchema = z.object({
  kind: z.literal("intentlens-run"),
  exportVersion: z.literal(EXPORT_VERSION),
  schemaVersion: z.literal(SCHEMA_VERSION),
  appVersion: z.string().min(1),
  // The only field that differs between two exports of the same inputs.
  exportedAt: z.iso.datetime(),
  simulated: z.literal(true),
  note: z.string(),
  inputs: z.object({
    page: z.object({ url: z.string(), title: z.string() }),
    geo: iso3,
    impressions: z.number().int().positive(),
    seed: z.number().int().min(0),
  }),
  summary: z.object({
    contextualClearingCpm: z.number().nullable(),
    controlClearingCpm: z.number().nullable(),
    contextualWinner: z.string().nullable(),
    controlWinner: z.string().nullable(),
    ctrLift: z.number().nullable(),
    verdict: z.string(),
  }),
  signal: ContextSignalSchema,
  auction: z.object({ contextual: AuctionResponseSchema, control: AuctionResponseSchema }),
  experiment: ExperimentResultSchema,
});
export type RunExport = z.infer<typeof RunExportSchema>;

// ---------- Heuristic vs LLM comparison ----------

export const CompareRequestSchema = AnalyzeRequestSchema;
export type CompareRequest = z.infer<typeof CompareRequestSchema>;

export const FieldComparisonSchema = z.object({
  field: z.string(),
  label: z.string(),
  heuristic: z.string(),
  llm: z.string(),
  // null for list fields (keywords, entities), which show overlap instead of a yes/no.
  agree: z.boolean().nullable(),
});
export type FieldComparison = z.infer<typeof FieldComparisonSchema>;

export const LlmOriginSchema = z.enum(["fixture", "cache", "live"]);
export type LlmOrigin = z.infer<typeof LlmOriginSchema>;

export const CompareResponseSchema = z.object({
  heuristic: ContextSignalSchema,
  // null when no LLM label exists and none could be made; the reason says why.
  llm: ContextSignalSchema.nullable(),
  llmFrom: LlmOriginSchema.nullable(),
  llmUnavailableReason: z.string().nullable(),
  fields: z.array(FieldComparisonSchema),
  agreement: z.object({ agreed: z.number().int().min(0), total: z.number().int().min(0) }).nullable(),
});
export type CompareResponse = z.infer<typeof CompareResponseSchema>;

// ---------- Similar pages ----------

export const SimilarPageSchema = z.object({
  sampleId: z.string(),
  title: z.string(),
  score: z.number().min(0).max(1),
  sharedTerms: z.array(z.string()),
  topCategory: z.object({ id: z.string(), name: z.string(), tier1: z.string() }),
  // Shown next to the score: a similar page is not necessarily a safe one.
  suitability: SuitabilityTierSchema,
  sensitive: z.boolean(),
  intent: IntentStageSchema,
});
export type SimilarPage = z.infer<typeof SimilarPageSchema>;

// ---------- Plain-language brief -> deal rules ----------

// Body of POST /api/brief. The length cap comes from deals.json (brief.maxChars)
// and is checked by the pipeline; this bound only stops oversized bodies.
export const BriefRequestSchema = z.strictObject({ brief: z.string().max(5000) });
export type BriefRequest = z.infer<typeof BriefRequestSchema>;

export const BriefSourceSchema = z.enum(["llm", "heuristic"]);
export type BriefSource = z.infer<typeof BriefSourceSchema>;

export const BriefResponseSchema = z.object({
  rules: DealRulesSchema,
  // One line per choice ("travel.hotels: hotel"), so the trader can check the translation.
  notes: z.array(z.string()),
  // False when no category, intent or country was found; the builder then keeps its rules.
  recognised: z.boolean(),
  source: BriefSourceSchema,
  model: z.string().optional(),
  fallbackReason: z.string().optional(),
});
export type BriefResponse = z.infer<typeof BriefResponseSchema>;
