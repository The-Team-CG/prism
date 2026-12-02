import type { PrismConformeExecution } from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";
import { addendumSignedAmount, type ClientAddendum } from "../../../client-dashboard/addenda/model/client-addenda-rules";
import { money } from "../../../client-dashboard/workspace/model/client-dashboard-view-rules";

/** One line of what was agreed: the conforme, or a change to it. */
export interface AgreementLine {
  id: string;
  title: string;
  detail: string;
  amount: string | null;
  state: "signed" | "waiting";
  /** The addendum the line opens over the page; null for the conforme itself. */
  addendumId: string | null;
}

const signedOn = (at: string | null | undefined) => (at ? formatPortalDate(at).replace(/, \d{4}$/, "") : "");

/**
 * The conforme and the addenda PMCM sent after it, oldest first: what the client agreed to and every change since.
 * An addendum PMCM is still preparing, withdrew or replaced is not part of the agreement, so it is left out.
 */
export function agreementHistory(execution: PrismConformeExecution, addenda: readonly ClientAddendum[]): AgreementLine[] {
  const total = execution.document.kind === "quotation" ? execution.document.total : null;
  const conforme: AgreementLine = {
    id: execution.id,
    title: "Conforme",
    detail: execution.status === "completed" ? `Signed ${signedOn(execution.completedAt)} · both sides` : "PMCM signed · waiting for you",
    amount: total === null ? null : money.format(total),
    state: execution.status === "completed" ? "signed" : "waiting",
    addendumId: null,
  };
  const changes = addenda
    .filter((addendum) => addendum.document && (addendum.awaitsClient || addendum.signatures.some((signature) => signature.actorRole === "client")))
    .map((addendum): AgreementLine => {
      const clientSignature = addendum.signatures.find((signature) => signature.actorRole === "client");
      return {
        id: addendum.id,
        title: addendum.kind === "post_event" ? "Post-event addendum" : `Addendum ${addendum.versionNumber} · ${addendum.title}`,
        detail: clientSignature ? `Signed ${signedOn(clientSignature.signedAt)}` : "PMCM signed · waiting for you",
        amount: addendum.amount === null ? null : addendumSignedAmount(addendum.amount),
        state: addendum.awaitsClient ? "waiting" : "signed",
        addendumId: addendum.id,
      };
    })
    .reverse();
  return [conforme, ...changes];
}
