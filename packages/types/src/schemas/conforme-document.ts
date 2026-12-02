import { z } from "zod";

export const signatureMarkSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("drawn"),
    strokes: z.array(z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(2).max(600)).min(1).max(80),
  }),
  z.object({ kind: z.literal("typed"), name: z.string().trim().min(2).max(80) }),
]);
export type PrismSignatureMark = z.infer<typeof signatureMarkSchema>;

export const conformeScopeLineSchema = z.object({
  letter: z.string(),
  category: z.string(),
  items: z.array(z.string()),
  amount: z.number().int().nonnegative(),
});

export const conformePaymentTermSchema = z.object({
  label: z.string(),
  dueOn: z.string().nullable(),
  amount: z.number().int().nonnegative(),
});

export const conformeQuotationSchema = z.object({
  kind: z.literal("quotation"),
  number: z.string(),
  version: z.number().int().positive(),
  issuedOn: z.string(),
  client: z.object({ companyName: z.string(), contactName: z.string(), email: z.string() }),
  event: z.object({ name: z.string(), date: z.string(), venue: z.string(), description: z.string() }),
  proposal: z.object({ versionNumber: z.number().int().positive(), option: z.enum(["A", "B"]).nullable() }),
  scope: z.array(conformeScopeLineSchema),
  notes: z.array(z.string()),
  paymentTerms: z.array(conformePaymentTermSchema),
  subtotal: z.number().int().nonnegative(),
  vatRate: z.number().nonnegative(),
  vatAmount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  payTo: z.array(z.object({ label: z.string(), details: z.string() })),
});

export const conformeTextDocumentSchema = z.object({ kind: z.literal("text"), text: z.string() });

export const conformeDocumentSchema = z.discriminatedUnion("kind", [conformeQuotationSchema, conformeTextDocumentSchema]);
export type PrismConformeDocument = z.infer<typeof conformeDocumentSchema>;
export type PrismConformeQuotation = z.infer<typeof conformeQuotationSchema>;

export const conformeApproverSchema = z.object({
  mark: signatureMarkSchema,
  title: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional(),
});
export type ConformeApproverInput = z.infer<typeof conformeApproverSchema>;

export const prepareConformeSchema = z.object({
  vatEnabled: z.boolean(),
  notes: z.array(z.string().trim().min(1).max(500)).max(12),
  approver: conformeApproverSchema,
});
export type PrepareConformeInput = z.infer<typeof prepareConformeSchema>;

export const conformeClientSignatureSchema = z.object({
  mark: signatureMarkSchema,
  representativeName: z.string().trim().min(2).max(120),
  designation: z.string().trim().min(1).max(80),
  companyAddress: z.string().trim().min(5).max(300),
});
export type ConformeClientSignatureInput = z.infer<typeof conformeClientSignatureSchema>;

export const conformeQuotationSourceSchema = z.object({
  number: z.string(),
  version: z.number().int().positive(),
  issuedOn: z.string(),
  client: conformeQuotationSchema.shape.client,
  event: z.object({ name: z.string(), date: z.string(), venue: z.string() }),
  proposal: z.object({ versionNumber: z.number().int().positive(), title: z.string(), option: z.enum(["A", "B"]).nullable() }),
  categories: z.array(z.object({
    category: z.string(),
    subtotal: z.number().int().nonnegative(),
    items: z.array(z.object({ description: z.string(), quantity: z.number() })),
  })),
  payTo: conformeQuotationSchema.shape.payTo,
});
export type PrismConformeQuotationSource = z.infer<typeof conformeQuotationSourceSchema>;

export const savedApprovalSchema = z.object({ title: z.string(), phone: z.string().nullable(), mark: signatureMarkSchema.nullable() });
export type PrismSavedApproval = z.infer<typeof savedApprovalSchema>;

export const conformeDraftResponseSchema = z.object({
  source: conformeQuotationSourceSchema,
  defaultNotes: z.array(z.string()),
  approver: savedApprovalSchema.nullable(),
});
export type PrismConformeDraft = z.infer<typeof conformeDraftResponseSchema>;

export const conformeSignatureSchema = z.object({
  id: z.string(),
  actorRole: z.string(),
  actorName: z.string(),
  title: z.string().nullable(),
  phone: z.string().nullable(),
  companyAddress: z.string().nullable(),
  mark: signatureMarkSchema.nullable(),
  consentTextVersion: z.string(),
  signedAt: z.string(),
});
export type PrismConformeSignature = z.infer<typeof conformeSignatureSchema>;

export const conformeExecutionSchema = z.object({
  id: z.string(),
  inquiryId: z.string(),
  eventId: z.string().nullable(),
  templateVersion: z.number().int().positive(),
  document: conformeDocumentSchema,
  documentSha256: z.string(),
  status: z.enum(["awaiting_client", "completed", "superseded"]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismConformeExecution = z.infer<typeof conformeExecutionSchema>;

export const conformeExecutionsResponseSchema = z.object({ executions: z.array(conformeExecutionSchema) });

export const addendumLineSchema = z.object({
  label: z.string(),
  detail: z.string(),
  amount: z.number().int().nullable(),
  waived: z.boolean(),
});

export const addendumDocumentSchema = z.object({
  kind: z.literal("addendum"),
  purpose: z.enum(["change", "post_event"]),
  number: z.string(),
  version: z.number().int().positive(),
  issuedOn: z.string(),
  title: z.string(),
  summary: z.string(),
  client: conformeQuotationSchema.shape.client,
  event: z.object({ name: z.string(), date: z.string(), venue: z.string() }),
  lines: z.array(addendumLineSchema),
  previousTotal: z.number().int().nullable(),
  subtotal: z.number().int(),
  vatRate: z.number().nonnegative(),
  vatAmount: z.number().int(),
  total: z.number().int(),
  newTotal: z.number().int().nullable(),
  paymentTerms: z.array(conformePaymentTermSchema),
  payTo: conformeQuotationSchema.shape.payTo,
});
export type PrismAddendumDocument = z.infer<typeof addendumDocumentSchema>;

export const addendumConformeDocumentSchema = z.discriminatedUnion("kind", [addendumDocumentSchema, conformeTextDocumentSchema]);
export type PrismAddendumConformeDocument = z.infer<typeof addendumConformeDocumentSchema>;

export const prepareAddendumSchema = z.object({ approver: conformeApproverSchema });
export type PrepareAddendumInput = z.infer<typeof prepareAddendumSchema>;

export const signAddendumSchema = conformeClientSignatureSchema.extend({
  versionNumber: z.number().int().positive(),
  documentSha256: z.string().regex(/^[a-f0-9]{64}$/i),
});
export type SignAddendumInput = z.infer<typeof signAddendumSchema>;

export const addendumConformeExecutionSchema = z.object({
  id: z.string(),
  addendumId: z.string(),
  eventId: z.string(),
  versionNumber: z.number().int().positive(),
  document: addendumConformeDocumentSchema,
  documentSha256: z.string(),
  status: z.enum(["awaiting_client", "completed", "withdrawn"]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismAddendumConformeExecution = z.infer<typeof addendumConformeExecutionSchema>;

export const postEventAddendumSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  versionNumber: z.number().int().positive(),
  status: z.enum(["awaiting_client", "completed", "withdrawn"]),
  document: addendumDocumentSchema,
  documentSha256: z.string(),
  statementId: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismPostEventAddendum = z.infer<typeof postEventAddendumSchema>;
export const postEventAddendaResponseSchema = z.object({ addenda: z.array(postEventAddendumSchema) });
