/** Reference to the executed addendum conforme carried by the commercial billing record it changed. */
export interface PrismAddendumConformeTraceReference {
  executionId: string;
  addendumId: string;
  versionNumber: number;
  documentSha256: string;
  executedAt: string;
}
