"use client";

import type { PrismAddendumConformeDocument, PrismAddendumDocument, PrismConformeDocument, PrismConformeSignature } from "@prism/types";
import { SignatureMark } from "./signature";
import { cn } from "./utils";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 });

function longDate(value: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: day ? "UTC" : "Asia/Manila" }).format(new Date(day ? `${value}T00:00:00Z` : value));
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

function Amount({ value, strong }: { value: number; strong?: boolean }) {
  return <span className={cn("shrink-0 tabular-nums", strong ? "font-semibold text-foreground" : "text-foreground")}>{peso.format(value)}</span>;
}

/**
 * UAT 5.1: the conforme as both parties read and sign it, in PMCM's format: the scope of work by category with amounts,
 * notes, payment terms, VAT and total, where to pay, PMCM's approval and the client's conforme. The same view in PMCM's
 * preview and on the client's conforme page; the PDF prints the same content.
 */
export function ConformeDocument({ document, approver, client, className }: {
  document: PrismConformeDocument | PrismAddendumConformeDocument;
  /** PMCM's signature on "Approved by"; absent in PMCM's preview before signing. */
  approver?: PrismConformeSignature | null;
  /** The client's conforme signature, once signed. */
  client?: PrismConformeSignature | null;
  className?: string;
}) {
  if (document.kind === "addendum") return <AddendumBody document={document} approver={approver} client={client} className={className} />;
  if (document.kind === "text") {
    return <article aria-label="Conforme" className={cn("whitespace-pre-wrap text-sm leading-6 text-foreground", className)}>{document.text}</article>;
  }
  return (
    <article aria-label="Conforme" className={cn("space-y-6", className)}>
      <header className="space-y-3">
        <p className="text-sm text-muted-foreground">{longDate(document.issuedOn)} · {document.number} · version {document.version}</p>
        <div>
          <p className="text-base font-semibold text-foreground">{document.client.companyName || document.client.contactName}</p>
          {document.client.companyName ? <p className="text-sm text-muted-foreground">Attention: {document.client.contactName}</p> : null}
        </div>
        <div>
          <h2 className="text-xl font-semibold text-foreground">{document.event.name} on {longDate(document.event.date)}</h2>
          <p className="text-sm text-muted-foreground">
            {document.event.description}{document.proposal.option ? ` (Option ${document.proposal.option})` : ""}
          </p>
        </div>
      </header>

      <section aria-label="Scope of work">
        <div className="flex justify-between border-b-2 border-foreground pb-2 text-xs font-semibold text-muted-foreground">
          <span>Scope of work</span>
          <span>Amount</span>
        </div>
        <ol className="divide-y divide-border">
          {document.scope.map((line) => (
            <li key={line.letter} className="flex justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{line.letter}. {line.category}</p>
                {line.items.length ? <p className="mt-1 text-sm text-muted-foreground">{line.items.join(" · ")}</p> : null}
              </div>
              {line.amount === 0 ? <span className="shrink-0 text-sm font-semibold text-destructive">FREE</span> : <Amount value={line.amount} />}
            </li>
          ))}
        </ol>
        <dl className="space-y-1 border-t border-border pt-3 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Subtotal</dt><dd><Amount value={document.subtotal} /></dd></div>
          {document.vatRate > 0 ? (
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{Math.round(document.vatRate * 100)}% VAT</dt><dd><Amount value={document.vatAmount} /></dd></div>
          ) : null}
          <div className="flex justify-between gap-4 border-t-2 border-foreground pt-2 text-base"><dt className="font-semibold text-foreground">Total</dt><dd><Amount value={document.total} strong /></dd></div>
        </dl>
      </section>

      {document.notes.length ? (
        <section aria-label="Notes" className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">Notes</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
            {document.notes.map((note, index) => <li key={index}>{note}</li>)}
          </ul>
        </section>
      ) : null}

      <section aria-label="Payment terms" className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">Payment terms</h3>
        <ul className="divide-y divide-border text-sm">
          {document.paymentTerms.map((term) => (
            <li key={term.label} className="flex justify-between gap-4 py-2">
              <span className="text-foreground">{term.label}{term.dueOn ? `, on ${longDate(term.dueOn)}` : ""}</span>
              <Amount value={term.amount} />
            </li>
          ))}
        </ul>
        {document.payTo.length ? (
          <div className="pt-2 text-sm">
            <p className="font-semibold text-foreground">Pay to PMCM Events Management</p>
            {document.payTo.map((method) => <p key={`${method.label}-${method.details}`} className="text-muted-foreground">{method.label}: {method.details}</p>)}
          </div>
        ) : null}
      </section>

      <Signatures client={client} companyName={document.client.companyName} approver={approver} />
    </article>
  );
}

function Signatures({ approver, client, companyName }: { approver?: PrismConformeSignature | null; client?: PrismConformeSignature | null; companyName: string }) {
  return (
    <>
      <section aria-label="Approved by" className="space-y-1 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">Approved by</p>
        {approver?.mark ? <SignatureMark mark={approver.mark} /> : <p className="py-4 text-sm text-muted-foreground">Signed when PMCM sends it.</p>}
        {approver ? (
          <div className="text-sm text-foreground">
            <p className="font-semibold">{approver.actorName}</p>
            {approver.title ? <p>{approver.title}</p> : null}
            <p>PMCM Events Management</p>
            {approver.phone ? <p className="text-muted-foreground">{approver.phone}</p> : null}
            <p className="text-muted-foreground">{longDate(approver.signedAt)}</p>
          </div>
        ) : null}
      </section>

      <section aria-label="Conforme" className="space-y-3 border-t border-border pt-4">
        <h3 className="text-base font-semibold text-foreground">Conforme</h3>
        <dl className="space-y-2">
          <Field label="Company name">{companyName || "—"}</Field>
          <Field label="Company address">{client?.companyAddress ?? "—"}</Field>
          <Field label="Representative">{client?.actorName ?? "—"}</Field>
          <Field label="Designation">{client?.title ?? "—"}</Field>
          <Field label="Signature">{client?.mark ? <SignatureMark mark={client.mark} /> : "Not signed yet"}</Field>
          <Field label="Date">{client ? longDate(client.signedAt) : "—"}</Field>
        </dl>
      </section>
    </>
  );
}

function signedAmount(value: number) {
  return `${value < 0 ? "−" : ""}${peso.format(Math.abs(value))}`;
}

type AddendumLine = PrismAddendumDocument["lines"][number];

function AddendumHeader({ document }: { document: PrismAddendumDocument }) {
  return (
    <header className="space-y-3">
      <p className="text-sm text-muted-foreground">{longDate(document.issuedOn)} · {document.number}</p>
      <div>
        <p className="text-base font-semibold text-foreground">{document.client.companyName || document.client.contactName}</p>
        {document.client.companyName ? <p className="text-sm text-muted-foreground">Attention: {document.client.contactName}</p> : null}
      </div>
      <div>
        <h2 className="text-xl font-semibold text-foreground">
          {document.purpose === "post_event" ? "Post-event addendum to the conforme" : `Addendum to the conforme: ${document.title}`}
        </h2>
        <p className="text-sm text-muted-foreground">{document.event.name} on {longDate(document.event.date)}{document.summary ? ` · ${document.summary}` : ""}</p>
      </div>
    </header>
  );
}

/** A line's amount: none for a note, struck through and Waived when waived, else the signed figure. */
function AddendumLineAmount({ line }: { line: AddendumLine }) {
  if (line.amount === null) return null;
  if (line.waived) return <span className="shrink-0 text-sm"><span className="text-muted-foreground line-through">{peso.format(line.amount)}</span> <span className="font-semibold text-success">Waived</span></span>;
  return <span className="shrink-0 tabular-nums text-foreground">{signedAmount(line.amount)}</span>;
}

/** VAT when charged, the total due (or the change), and for a change the conforme total before and after. */
function AddendumTotals({ document }: { document: PrismAddendumDocument }) {
  return (
    <dl className="space-y-1 border-t border-border pt-3 text-sm">
      {document.vatRate > 0 ? (
        <>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{signedAmount(document.subtotal)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{Math.round(document.vatRate * 100)}% VAT</dt><dd className="tabular-nums">{signedAmount(document.vatAmount)}</dd></div>
        </>
      ) : null}
      <div className="flex justify-between gap-4 border-t-2 border-foreground pt-2 text-base">
        <dt className="font-semibold text-foreground">{document.purpose === "post_event" ? "Total due" : "Change to the total"}</dt>
        <dd className="font-semibold tabular-nums text-foreground">{signedAmount(document.total)}</dd>
      </div>
      {document.purpose === "change" && document.previousTotal !== null && document.newTotal !== null ? (
        <div className="flex justify-between gap-4 text-muted-foreground">
          <dt>Conforme total</dt>
          <dd className="tabular-nums">{peso.format(document.previousTotal)} → <span className="font-semibold text-foreground">{peso.format(document.newTotal)}</span></dd>
        </div>
      ) : null}
    </dl>
  );
}

/** When each part is due and where to pay, when the addendum has either. */
function AddendumPayment({ document }: { document: PrismAddendumDocument }) {
  if (!document.paymentTerms.length && !document.payTo.length) return null;
  return (
    <section aria-label="Payment" className="space-y-1 text-sm">
      {document.paymentTerms.map((term) => (
        <p key={term.label} className="flex justify-between gap-4">
          <span className="text-foreground">{term.label}{term.dueOn ? `, by ${longDate(term.dueOn)}` : ""}</span>
          <span className="tabular-nums">{peso.format(term.amount)}</span>
        </p>
      ))}
      {document.payTo.length ? (
        <div className="pt-2">
          <p className="font-semibold text-foreground">Pay to PMCM Events Management</p>
          {document.payTo.map((method) => <p key={`${method.label}-${method.details}`} className="text-muted-foreground">{method.label}: {method.details}</p>)}
        </div>
      ) : null}
    </section>
  );
}

/**
 * UAT CON-3/CON-4: an addendum in the conforme's format: what changes, the amounts (a waived charge is shown and not
 * billed), VAT, the total before and after, when it is due, PMCM's approval and the client's conforme.
 */
function AddendumBody({ document, approver, client, className }: {
  document: PrismAddendumDocument;
  approver?: PrismConformeSignature | null;
  client?: PrismConformeSignature | null;
  className?: string;
}) {
  return (
    <article aria-label="Addendum" className={cn("space-y-6", className)}>
      <AddendumHeader document={document} />
      <section aria-label="What changes">
        <div className="flex justify-between border-b-2 border-foreground pb-2 text-xs font-semibold text-muted-foreground">
          <span>{document.purpose === "post_event" ? "Charges and waivers" : "What changes"}</span>
          <span>Amount</span>
        </div>
        <ol className="divide-y divide-border">
          {document.lines.map((line, index) => (
            <li key={`${line.label}-${index}`} className="flex justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{line.label}</p>
                {line.detail ? <p className="mt-1 text-sm text-muted-foreground">{line.detail}</p> : null}
              </div>
              <AddendumLineAmount line={line} />
            </li>
          ))}
        </ol>
        <AddendumTotals document={document} />
      </section>
      <AddendumPayment document={document} />
      <Signatures approver={approver} client={client} companyName={document.client.companyName} />
    </article>
  );
}
