import { z } from 'zod';
import { conformeClientSignatureSchema } from './conforme-document.js';

/** The client signs the exact conforme version shown: its id, version and SHA-256, with their signature and details. */
export const signConformeExecutionSchema = conformeClientSignatureSchema.extend({
  executionId: z.string().trim().min(1).max(128),
  templateVersion: z.number().int().positive(),
  documentSha256: z.string().regex(/^[a-f0-9]{64}$/i),
});
export type SignConformeExecutionInput = z.infer<typeof signConformeExecutionSchema>;
