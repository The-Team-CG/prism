import { z } from "zod";

/**
 * A signature as the signer made it: pen strokes, each a list of [x, y] points scaled to 0–1 of the signing pad (so it
 * prints sharp at any size), or a typed name.
 */
export const signatureMarkSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("drawn"),
    strokes: z.array(z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(2).max(600)).min(1).max(80),
  }),
  z.object({ kind: z.literal("typed"), name: z.string().trim().min(2).max(80) }),
]);
export type PrismSignatureMark = z.infer<typeof signatureMarkSchema>;

/** One lettered line of the scope of work: a proposal category with what it includes and its amount (0 is FREE). */
export const conformeScopeLineSchema = z.object({
  letter: z.string(),
  category: z.string(),
  items: z.array(z.string()),
  amount: z.number().int().nonnegative(),
});

/** A payment PMCM asks for: the share, when it is due (null: upon confirmation) and the amount. */
export const conformePaymentTermSchema = z.object({
  label: z.string(),
  dueOn: z.string().nullable(),
  amount: z.number().int().nonnegative(),
});

/**
 * UAT 5.1: the conforme in PMCM's own format, built from the approved proposal: the client and event, the scope of work
 * by category with amounts, PMCM's notes, the payment terms with their dates, VAT, the total and where to pay.
 */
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

/** A conforme prepared before the quotation format: its text as the client saw and acknowledged it. */
export const conformeTextDocumentSchema = z.object({ kind: z.literal("text"), text: z.string() });

export const conformeDocumentSchema = z.discriminatedUnion("kind", [conformeQuotationSchema, conformeTextDocumentSchema]);
export type PrismConformeDocument = z.infer<typeof conformeDocumentSchema>;
export type PrismConformeQuotation = z.infer<typeof conformeQuotationSchema>;

/** The PMCM signer on "Approved by": their signature, title and phone as the conforme prints them. */
export const conformeApproverSchema = z.object({
  mark: signatureMarkSchema,
  title: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional(),
});
export type ConformeApproverInput = z.infer<typeof conformeApproverSchema>;

/** PMCM prepares the conforme from the approved proposal and signs it as approver; the client then signs. */
export const prepareConformeSchema = z.object({
  vatEnabled: z.boolean(),
  notes: z.array(z.string().trim().min(1).max(500)).max(12),
  approver: conformeApproverSchema,
});
export type PrepareConformeInput = z.infer<typeof prepareConformeSchema>;

/** The client signs the conforme page: their signature, name, designation and company address. */
export const conformeClientSignatureSchema = z.object({
  mark: signatureMarkSchema,
  representativeName: z.string().trim().min(2).max(120),
  designation: z.string().trim().min(1).max(80),
  companyAddress: z.string().trim().min(5).max(300),
});
export type ConformeClientSignatureInput = z.infer<typeof conformeClientSignatureSchema>;

/**
 * What a conforme is built from: the approved proposal package, the client and event, and where PMCM is paid. PMCM's
 * choices (VAT, notes) turn it into the quotation with `buildConformeQuotation`, on screen and on the server alike.
 */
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

/** The title, phone and signature PMCM last approved a conforme or addendum with, to sign the next one. */
export const savedApprovalSchema = z.object({ title: z.string(), phone: z.string().nullable(), mark: signatureMarkSchema.nullable() });
export type PrismSavedApproval = z.infer<typeof savedApprovalSchema>;

/** PMCM's "Prepare conforme": the source, the notes it starts from, and their last approver details to sign with. */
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
  /** PMCM's title on "Approved by", or the client representative's designation. */
  title: z.string().nullable(),
  /** PMCM's phone on "Approved by". */
  phone: z.string().nullable(),
  /** The client's company address on the conforme page. */
  companyAddress: z.string().nullable(),
  /** The signature as made; null for an acknowledgment recorded before signatures were drawn or typed. */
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
  /** The conforme as both parties read and sign it; its canonical text hashes to documentSha256. */
  document: conformeDocumentSchema,
  documentSha256: z.string(),
  /** PMCM signs when it prepares a version, so a version waits only for the client. */
  status: z.enum(["awaiting_client", "completed", "superseded"]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismConformeExecution = z.infer<typeof conformeExecutionSchema>;

export const conformeExecutionsResponseSchema = z.object({ executions: z.array(conformeExecutionSchema) });

/** One line of an addendum: what changes, and its amount in whole pesos (negative lowers the total; null changes scope only). */
export const addendumLineSchema = z.object({
  label: z.string(),
  detail: z.string(),
  amount: z.number().int().nullable(),
  /** A charge PMCM waived: shown with its amount, not billed. */
  waived: z.boolean(),
});

/**
 * UAT CON-3/CON-4: an addendum to the signed conforme, in the conforme's format. `change` records a priced change
 * before the event; `post_event` groups the extra charges and waivers after it. VAT follows the conforme.
 */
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
  /** The conforme total before this addendum; null when the conforme carried no amounts. */
  previousTotal: z.number().int().nullable(),
  /** The lines that are billed, before VAT. */
  subtotal: z.number().int(),
  vatRate: z.number().nonnegative(),
  vatAmount: z.number().int(),
  total: z.number().int(),
  newTotal: z.number().int().nullable(),
  paymentTerms: z.array(conformePaymentTermSchema),
  payTo: conformeQuotationSchema.shape.payTo,
});
export type PrismAddendumDocument = z.infer<typeof addendumDocumentSchema>;

/** An addendum conforme prepared before the structured format: its text as the client read it. */
export const addendumConformeDocumentSchema = z.discriminatedUnion("kind", [addendumDocumentSchema, conformeTextDocumentSchema]);
export type PrismAddendumConformeDocument = z.infer<typeof addendumConformeDocumentSchema>;

/** PMCM signs an addendum as approver when sending it; the client's signature completes it. */
export const prepareAddendumSchema = z.object({ approver: conformeApproverSchema });
export type PrepareAddendumInput = z.infer<typeof prepareAddendumSchema>;

/** The client signs the exact addendum version shown. */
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
  /** withdrawn: PMCM withdrew the addendum before the client signed. */
  status: z.enum(["awaiting_client", "completed", "withdrawn"]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismAddendumConformeExecution = z.infer<typeof addendumConformeExecutionSchema>;

/** UAT CON-4: the post-event addendum: the extra charges and waivers after the event, signed by PMCM and the client. */
export const postEventAddendumSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  versionNumber: z.number().int().positive(),
  status: z.enum(["awaiting_client", "completed", "withdrawn"]),
  document: addendumDocumentSchema,
  documentSha256: z.string(),
  /** The supplementary billing statement the client's signature issued; null while waiting, or when nothing is billed. */
  statementId: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  signatures: z.array(conformeSignatureSchema),
});
export type PrismPostEventAddendum = z.infer<typeof postEventAddendumSchema>;
export const postEventAddendaResponseSchema = z.object({ addenda: z.array(postEventAddendumSchema) });
