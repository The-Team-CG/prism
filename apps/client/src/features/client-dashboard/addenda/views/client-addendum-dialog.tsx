"use client";

import { FileSignature } from "lucide-react";
import { formatPortalDate } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { FocusPage } from "@prism/ui/overlay";
import { ClientSignatureForm } from "@/features/conforme/signature/views/client-signature-form";
import { useClientSignature } from "@/features/conforme/signature/view-models/use-client-signature";
import type { ClientAddendum } from "../model/client-addenda-rules";
import { useClientAddendaViewModel } from "../view-models/use-client-addenda-view-model";
import { useClientWorkspace } from "../../workspace/shared";

type AddendaVm = ReturnType<typeof useClientAddendaViewModel>;

/** The conforme page of the addendum: the client signs it here, which completes it. */
function SignAddendum({ addendum, vm, onClose }: { addendum: ClientAddendum; vm: AddendaVm; onClose: () => void }) {
  const state = useClientSignature(addendum.document?.kind === "addendum" ? addendum.document.client.contactName : "");
  const signing = vm.signingAddendumId === addendum.id;
  const confirmation = addendum.kind === "post_event"
    ? "By signing, you confirm these post-event charges for your company. The supplementary statement is issued when you sign."
    : "By signing, you confirm the changes and amounts above for your company. They take effect when you sign.";
  return (
    <>
      <ClientSignatureForm
        state={state}
        heading="Sign this addendum"
        confirmation={confirmation}
        signLabel="Sign addendum"
        signing={signing}
        canSign={Boolean(state.signature)}
        onSign={() => { if (state.signature) void vm.sign(addendum, state.signature).then((signed) => { if (signed) onClose(); }); }}
      />
      {vm.error ? <p role="alert" className="text-sm text-destructive">{vm.error}</p> : null}
    </>
  );
}

function AddendumDocument({ addendum }: { addendum: ClientAddendum }) {
  if (!addendum.document) return <p className="text-sm text-muted-foreground">PMCM hasn&apos;t sent this addendum for signing yet.</p>;
  return (
    <ConformeDocument
      document={addendum.document}
      approver={addendum.signatures.find((signature) => signature.actorRole === "pmcm")}
      client={addendum.signatures.find((signature) => signature.actorRole === "client")}
    />
  );
}

const addendumTitle = (addendum: ClientAddendum) => addendum.kind === "post_event" ? "Post-event addendum" : `Addendum ${addendum.versionNumber}: ${addendum.title}`;

/**
 * One addendum, opened from its row (or a `?addendum=` link), full screen: the document as PMCM sent it and, while it
 * waits for the client, the signature beside it.
 */
export function ClientAddendumDialog({ eventId, addendumId, onClose }: { eventId: string; addendumId: string; onClose: () => void }) {
  const { refresh } = useClientWorkspace();
  const vm = useClientAddendaViewModel(eventId, refresh);
  const addendum = vm.addenda.find((item) => item.id === addendumId);
  const download = addendum?.document ? (
    <Button asChild variant="outline"><a href={vm.pdfUrl(addendum)}>Download PDF</a></Button>
  ) : (
    <Button type="button" variant="outline" onClick={onClose}>Close</Button>
  );
  if (!addendum) {
    return (
      <FocusPage icon={FileSignature} open onClose={onClose} title={vm.status === "loading" ? "Addendum" : "This addendum is no longer available"} primaryAction={download}>
        {vm.status === "loading"
          ? <LoadingState label="Loading addendum…" />
          : <p className="text-sm text-muted-foreground">PMCM may have withdrawn or replaced it. Your Actions list shows what still needs you.</p>}
      </FocusPage>
    );
  }
  return (
    <FocusPage icon={FileSignature}
      open
      onClose={onClose}
      title={addendumTitle(addendum)}
      context={`Sent ${formatPortalDate(addendum.issuedAt)} · ${addendum.status}`}
      primaryAction={download}
      preview={addendum.awaitsClient ? <AddendumDocument addendum={addendum} /> : undefined}
      previewLabel="What you're signing"
      editLabel="Sign"
    >
      {addendum.awaitsClient ? <SignAddendum addendum={addendum} vm={vm} onClose={onClose} /> : <AddendumDocument addendum={addendum} />}
    </FocusPage>
  );
}
