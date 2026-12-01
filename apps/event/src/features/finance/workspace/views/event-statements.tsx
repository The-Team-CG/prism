"use client";

import { useState, type ReactNode } from "react";
import { FileText, Send } from "lucide-react";
import type { PrismBillingStatement } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Card } from "@prism/ui/components/card";
import { toast } from "@prism/ui/components/sonner";
import { formatPortalDate } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import { downloadStatementPdf } from "../data/finance-repository";
import type { EventStatementRow } from "../model/event-statements";

function saveFile(file: { blob: Blob; fileName: string }) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The statement's stored PDF, once it has one. */
function PdfButton({ statement }: { statement: PrismBillingStatement }) {
  const [busy, setBusy] = useState(false);
  if (!statement.storageObjectId || statement.storageState !== "stored") return null;
  const objectId = statement.storageObjectId;
  function download() {
    setBusy(true);
    downloadStatementPdf(objectId)
      .then((file) => saveFile({ blob: file.blob, fileName: `${statement.number}.pdf` }))
      .catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : "Could not download the statement."))
      .finally(() => setBusy(false));
  }
  return <Button size="sm" variant="outline" disabled={busy} onClick={download}><FileText className="size-4" aria-hidden /> {busy ? "Preparing…" : "PDF"}</Button>;
}

function StatementRow({ row, busy, onSend }: { row: EventStatementRow; busy: boolean; onSend: (statementId: string) => Promise<void> }) {
  const { statement } = row;
  return (
    <li className="grid gap-2 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{statement.number}</p>
          {row.from ? <p className="text-xs text-muted-foreground">{row.from}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums text-foreground">{formatPeso(statement.totalAmount)}</p>
          {row.sent
            ? <p className="text-xs text-muted-foreground">Sent {statement.sentAt ? formatPortalDate(statement.sentAt) : ""}</p>
            : <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-attention"><span aria-hidden className="size-1.5 rounded-full bg-current" />Not sent: the client cannot see it yet</p>}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground" aria-label={`What ${statement.number} bills`}>
        {statement.lineItems.map((line, index) => <li key={`${line.label}-${index}`}>{line.label} <span className="tabular-nums">{formatPeso(line.amount)}</span></li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        {row.sent ? null : <Button size="sm" disabled={busy} onClick={() => void onSend(statement.id)}><Send className="size-4" aria-hidden /> Send to client</Button>}
        <PdfButton statement={statement} />
        {row.sent ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onSend(statement.id)}>Send again</Button> : null}
      </div>
    </li>
  );
}

/**
 * Every statement the client gets for this event, each with what it bills, whether it was sent, and its PDF. A
 * statement nobody has sent is the thing to act on, so it says so and carries the Send button.
 */
export function EventStatements({ rows, busy, onSend, empty, children }: {
  rows: EventStatementRow[];
  busy: boolean;
  onSend: (statementId: string) => Promise<void>;
  /** Said when nothing has been issued yet. */
  empty: string;
  /** Anything still to be billed, under the statements. */
  children?: ReactNode;
}) {
  const unsent = rows.filter((row) => !row.sent);
  async function sendAll() {
    // One at a time: each send is its own audited command.
    for (const row of unsent) await onSend(row.statement.id);
  }
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">Statements <span className="font-normal tabular-nums text-muted-foreground">{rows.length}</span></h2>
        {unsent.length > 1 ? <Button size="sm" disabled={busy} onClick={() => void sendAll()}><Send className="size-4" aria-hidden /> Send all {unsent.length}</Button> : null}
      </div>
      {rows.length ? <ul className="divide-y divide-border">{rows.map((row) => <StatementRow key={row.statement.id} row={row} busy={busy} onSend={onSend} />)}</ul>
        : <p className="px-5 py-4 text-sm text-muted-foreground">{empty}</p>}
      {children ? <div className="border-t border-border px-5 py-4">{children}</div> : null}
    </Card>
  );
}
