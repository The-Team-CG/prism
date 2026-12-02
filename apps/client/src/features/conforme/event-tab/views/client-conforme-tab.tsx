"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Download, FileSignature } from "lucide-react";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { LoadingState } from "@prism/ui/components/loading-state";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { ClientSignatureForm } from "../../signature/views/client-signature-form";
import { useClientEventConformeViewModel, type ClientEventConformeViewModel } from "../view-models/use-client-event-conforme-view-model";
import { ConformeSidePanel } from "./conforme-side-panel";

/**
 * The event's Conforme tab: the conforme PMCM signed, signed here by the client, and after it every addendum that
 * changed it. Before PMCM sends one the tab says when it comes.
 */
export function ClientConformeTab({ eventId, messagesHref, onSigned }: { eventId: string; messagesHref: string; onSigned: () => Promise<void> }) {
  const vm = useClientEventConformeViewModel(eventId, onSigned);
  if (vm.status === "loading") return <LoadingState label="Loading the conforme…" />;
  if (vm.status === "error") return <p role="alert" className="text-sm text-destructive">{vm.loadError}</p>;
  if (!vm.execution) {
    return (
      <PrismSection id="conforme-not-sent" title="Not sent yet" description="PMCM prepares the conforme from the proposal you approve. It shows here to read and sign.">
        <PrismEmptyLine icon={FileSignature}>Signing it confirms your event and opens Payments, Floor plan and Guests.</PrismEmptyLine>
      </PrismSection>
    );
  }
  return (
    <div className="space-y-5">
      <WaitingAddendum vm={vm} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ConformeRecord vm={vm} />
        <ConformeSidePanel vm={vm} messagesHref={messagesHref} className="max-lg:order-first lg:sticky lg:top-4" />
      </div>
    </div>
  );
}

function ConformeRecord({ vm }: { vm: ClientEventConformeViewModel }) {
  const execution = vm.execution!;
  return (
    <article className="min-w-0 rounded-2xl bg-card px-5 py-6 shadow-[0_1px_0_rgba(23,18,22,.04),0_18px_40px_-30px_rgba(23,18,22,.3)] sm:px-9 sm:py-8">
      <div className="mb-2 flex justify-end">
        <a href={vm.pdfUrl} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted">
          <Download aria-hidden className="size-4" />Download PDF
        </a>
      </div>
      <ConformeDocument document={execution.document} approver={vm.approver} client={vm.client} />
      {vm.awaitingClient ? (
        <section id="sign-conforme" aria-label="Sign the conforme" className="mt-8 scroll-mt-6">
          {vm.signError ? <p role="alert" className="mb-4 text-sm text-destructive">{vm.signError}</p> : null}
          <ClientSignatureForm
            state={vm.form}
            heading="Sign the conforme"
            confirmation="By signing, you confirm the arrangements, amounts and payment terms above for your company."
            signLabel="Sign the conforme"
            signing={vm.signing}
            canSign={vm.canSign}
            onSign={() => void vm.sign()}
          />
        </section>
      ) : null}
    </article>
  );
}

/** An addendum PMCM signed and the client has not: the one thing on this tab that needs them, above the record. */
function WaitingAddendum({ vm }: { vm: ClientEventConformeViewModel }) {
  const pathname = usePathname();
  const waiting = vm.waitingAddendum;
  const line = vm.history.find((entry) => entry.addendumId === waiting?.id);
  if (!waiting || !line) return null;
  return (
    <section aria-label="Addendum to sign" className="flex flex-wrap items-center gap-4 rounded-2xl border border-primary/20 bg-primary-soft px-5 py-4">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary"><FileSignature className="size-5" /></span>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="font-heading text-lg font-semibold text-foreground">{line.title} is waiting for your signature</h2>
        <p className="text-sm text-muted-foreground">{waiting.status}{line.amount ? ` · ${line.amount}` : ""}</p>
      </div>
      <Link href={`${pathname}?addendum=${encodeURIComponent(waiting.id)}`} scroll={false} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-strong max-sm:w-full max-sm:justify-center">
        Review and sign<ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}
