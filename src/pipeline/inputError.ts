import type { ErrorCode } from "@/core/contracts";

/** A request the pipeline understood but cannot serve; routes map it to the error envelope. */
export class PipelineInputError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PipelineInputError";
  }
}
