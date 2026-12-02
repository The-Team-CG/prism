"use client";

import Link from "next/link";
import { Download } from "lucide-react";
import type { PrismConformeExecution } from "@prism/types";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { formatPortalDate } from "@prism/ui/format-date";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { ClientSignatureForm } from "../../signature/views/client-signature-form";
import { useClientConformeViewModel, type ClientConformeViewModel } from "../view-models/use-client-conforme-view-model";

export function ClientConformeView() {
  const model = useClientConformeViewModel();
  if (model.busy) return <main className="mx-auto max-w-3xl px-5 py-16 text-sm text-muted-foreground">Loading your conforme…</main>;
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16">
      <header className="mb-8 space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Your conforme</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          This confirms your event with PMCM: what is included, the amounts and when payments are due. PMCM has signed it.
          Sign the conforme at the bottom to confirm, and your full event workspace opens.
        </p>
        <Link href="/dashboard" className="inline-flex min-h-10 items-center text-sm font-semibold text-primary hover:underline">Back to dashboard</Link>
      </header>
      {model.error ? <p role="alert" className="mb-6 text-sm text-destructive">{model.error}</p> : null}
      {model.execution ? <ConformeRecord model={model} execution={model.execution} /> : (
        <p className="text-sm text-muted-foreground">No conforme is waiting for you. Contact PMCM if you expected one.</p>
      )}
    </main>
  );
}

function ConformeRecord({ model, execution }: { model: ClientConformeViewModel; execution: PrismConformeExecution }) {
  const approver = execution.signatures.find((signature) => signature.actorRole === "pmcm");
  const client = execution.signatures.find((signature) => signature.actorRole === "client");
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ExecutionSelector model={model} />
        <a href={model.pdfUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          <Download className="size-4" /> Download PDF
        </a>
      </div>
      <ConformeDocument document={execution.document} approver={approver} client={client} />
      {execution.status === "awaiting_client" ? <SignConforme model={model} /> : null}
      {execution.status === "completed" ? (
        <p className="border-t border-border pt-5 text-sm text-foreground">
          You signed this conforme{client ? ` on ${formatPortalDate(client.signedAt)}` : ""}. Your event workspace is open.{" "}
          <Link href="/dashboard" className="font-semibold text-primary hover:underline">Go to your event</Link>
        </p>
      ) : null}
    </div>
  );
}

/** More than one event waiting for a signature: the client picks which conforme to read. */
function ExecutionSelector({ model }: { model: ClientConformeViewModel }) {
  if (model.executions.length <= 1) return <span />;
  return (
    <Select value={model.selectedId ?? ""} onValueChange={model.setSelectedId}>
      <SelectTrigger aria-label="Conforme" className="w-72 max-w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {model.executions.map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.document.kind === "quotation" ? `${item.document.event.name} · ${item.document.number}` : `Version ${item.templateVersion}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SignConforme({ model }: { model: ClientConformeViewModel }) {
  return (
    <ClientSignatureForm
      state={model}
      heading="Sign the conforme"
      confirmation="By signing, you confirm the arrangements, amounts and payment terms above for your company."
      signLabel="Sign the conforme"
      signing={model.signing}
      canSign={model.canSign}
      onSign={() => void model.sign()}
    />
  );
}
