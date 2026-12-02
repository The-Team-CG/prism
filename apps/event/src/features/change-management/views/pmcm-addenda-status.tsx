"use client";

import { useState } from "react";
import type { ConformeApproverInput, PrismAddendum, PrismEventFreezeException } from "@prism/types";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { SignAndSendDialog } from "@/features/conforme/approval/views/sign-and-send-dialog";
import { addendumConformeAction } from "../register/model/change-register-rules";

type SendAddendum = (addendumId: string, approver: ConformeApproverInput) => Promise<boolean>;

export function PmcmAddendaStatus({
  addenda,
  exceptions = [],
  busy = false,
  onSend,
  onWithdraw,
  pdfUrl,
}: {
  addenda: readonly PrismAddendum[];
  exceptions?: readonly PrismEventFreezeException[];
  busy?: boolean;
  onSend?: SendAddendum;
  /** The addendum's PDF, once it has been sent. */
  pdfUrl?: (addendumId: string) => string;
  onWithdraw?: (addendum: PrismAddendum, reason: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="pmcm-addenda-status" className="space-y-4 rounded-lg border border-border bg-card p-5">
      <div>
        <h2 id="pmcm-addenda-status" className="text-lg font-semibold">Scope freeze and addenda</h2>
        <p className="text-sm text-muted-foreground">An issued version can't be edited. You sign it and send it to the client; billing and quote amounts change when the client signs.</p>
      </div>
      {addenda.length === 0 ? <p className="text-sm text-muted-foreground">No addenda issued.</p> : (
        <ul className="space-y-3">
          {addenda.map((addendum) => (
            <AddendumRow key={addendum.id} addendum={addendum} busy={busy} onSend={onSend} onWithdraw={onWithdraw} pdfUrl={pdfUrl} />
          ))}
        </ul>
      )}
      {exceptions.length > 0 ? <div className="border-t border-border pt-3"><h3 className="text-sm font-semibold">Freeze exceptions</h3><ul className="mt-2 space-y-2 text-sm">{exceptions.map((exception) => <li key={exception.id} className="flex justify-between"><span>{exception.requestedChange}</span><span className="text-muted-foreground">{exception.status}</span></li>)}</ul></div> : null}
    </section>
  );
}

function AddendumRow({
  addendum,
  busy,
  onSend,
  onWithdraw,
  pdfUrl,
}: {
  addendum: PrismAddendum;
  busy: boolean;
  onSend?: SendAddendum;
  pdfUrl?: (addendumId: string) => string;
  onWithdraw?: (addendum: PrismAddendum, reason: string) => Promise<boolean>;
}) {
  return (
    <li className="space-y-2 border-b border-border pb-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span>
          <strong>Version {addendum.versionNumber}: {addendum.title}</strong>
          <br />
          <span className="text-muted-foreground">{addendum.summary || "Scope change recorded"}</span>
        </span>
        <span className="text-right text-xs text-muted-foreground">
          {addendum.signatureMethod === "scanned_document" ? "Scanned document" : addendum.signatureMethod}
          <br />
          {addendum.documentState === "pending" ? "Document pending" : "Document available"}
        </span>
      </div>
      <p className="text-xs font-medium">{addendumStateText(addendum)}</p>
      {addendum.status !== "withdrawn" ? <p className="text-xs text-muted-foreground">{addendumConformeStatusText(addendum)}</p> : null}
      {addendum.conforme ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-primary">View the addendum</summary>
          {pdfUrl ? <a href={pdfUrl(addendum.id)} className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">Download PDF</a> : null}
          <ConformeDocument
            className="mt-3"
            document={addendum.conforme.document}
            approver={addendum.conforme.signatures.find((signature) => signature.actorRole === "pmcm")}
            client={addendum.conforme.signatures.find((signature) => signature.actorRole === "client")}
          />
        </details>
      ) : null}
      <ConformeAction addendum={addendum} busy={busy} onSend={onSend} />
      {addendum.status === "pending" && onWithdraw ? <WithdrawAddendumForm addendum={addendum} busy={busy} onWithdraw={onWithdraw} /> : null}
    </li>
  );
}

/** UAT CON-3: PMCM signs the addendum and sends it to the client, whose signature completes it. */
function ConformeAction({ addendum, busy, onSend }: { addendum: PrismAddendum; busy: boolean; onSend?: SendAddendum }) {
  const [open, setOpen] = useState(false);
  if (addendumConformeAction(addendum) !== "send" || !onSend) return null;
  return (
    <>
      <button type="button" disabled={busy} onClick={() => setOpen(true)} className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        Sign and send to the client
      </button>
      {open ? (
        <SignAndSendDialog
          title={`Sign addendum ${addendum.versionNumber}: ${addendum.title}`}
          description="It goes to the client in the conforme's format, with your signature. Their signature completes it and applies its billing and quote changes."
          busy={busy}
          onSend={(approver) => onSend(addendum.id, approver)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function WithdrawAddendumForm({
  addendum,
  busy,
  onWithdraw,
}: {
  addendum: PrismAddendum;
  busy: boolean;
  onWithdraw: (addendum: PrismAddendum, reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="space-y-2 border-t border-border pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onWithdraw(addendum, reason.trim()).then((done) => {
          if (done) setReason("");
        });
      }}
    >
      <label className="block text-xs text-muted-foreground" htmlFor={`withdraw-reason-${addendum.id}`}>
        Withdraw this addendum. The reason is shared with the client. Billing and quotes are not changed.
      </label>
      <textarea
        id={`withdraw-reason-${addendum.id}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={2}
        className="w-full rounded-md border border-border bg-background p-2 text-sm"
      />
      <button type="submit" disabled={busy || reason.trim().length === 0} className="rounded-md border border-border px-3 py-1.5 text-sm font-semibold disabled:opacity-50">
        Withdraw addendum
      </button>
    </form>
  );
}

function addendumStateText(addendum: PrismAddendum): string {
  if (addendum.status === "effective") return "Effective. Billing and quote amounts reflect this change.";
  if (addendum.status === "withdrawn") return `Withdrawn${addendum.withdrawalReason ? `: ${addendum.withdrawalReason}` : ""}`;
  return "Pending. Billing and quote amounts change when the client signs it.";
}

function addendumConformeStatusText(addendum: PrismAddendum): string {
  if (!addendum.conforme) return "Not sent to the client yet";
  if (addendum.conforme.status === "awaiting_client") return "Signed by PMCM. Waiting for the client's signature";
  if (addendum.conforme.status === "withdrawn") return "Withdrawn before the client signed";
  return "Signed by PMCM and the client";
}
