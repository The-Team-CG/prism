import type { PrismAddendum, PrismConformeExecution, PrismPostEventAddendum } from "@prism/types";
import type { FileTone } from "@prism/ui/file-library";

export type GeneratedDocumentSources = {
  conforme: PrismConformeExecution | null;
  addenda: PrismAddendum[];
  postEventAddenda: PrismPostEventAddendum[];
};

export type GeneratedDocumentLinks = {
  conforme: () => string;
  addendum: (addendumId: string) => string;
  postEventAddendum: (addendumId: string) => string;
};

/** A PDF P.R.I.S.M. builds from the event's records, with where its signing stands. */
export type GeneratedDocument = {
  id: string;
  name: string;
  detail: string;
  addedAt: string;
  status: { label: string; tone: FileTone };
  href: string;
};

type Signing = { status: string; createdAt: string; completedAt: string | null };

function signing(execution: Signing): Pick<GeneratedDocument, "status" | "addedAt"> {
  return execution.status === "completed"
    ? { status: { label: "Signed by PMCM and the client", tone: "done" }, addedAt: execution.completedAt ?? execution.createdAt }
    : { status: { label: "Waiting for the client's signature", tone: "attention" }, addedAt: execution.createdAt };
}

/**
 * The conforme and every change and post-event addendum PMCM has sent, newest first. A withdrawn addendum, or one
 * not yet sent for signing, has no PDF to list.
 */
export function buildGeneratedDocuments(sources: GeneratedDocumentSources, links: GeneratedDocumentLinks): GeneratedDocument[] {
  const documents: GeneratedDocument[] = [];
  const { conforme } = sources;
  if (conforme && conforme.status !== "superseded") {
    documents.push({ id: `conforme-${conforme.id}`, name: "Conforme.pdf", detail: "Conforme", href: links.conforme(), ...signing(conforme) });
  }
  for (const addendum of sources.addenda) {
    const execution = addendum.conforme;
    if (!execution || execution.status === "withdrawn" || addendum.status === "withdrawn") continue;
    documents.push({
      id: `addendum-${addendum.id}`,
      name: `Change addendum ${addendum.versionNumber}.pdf`,
      detail: addendum.title,
      href: links.addendum(addendum.id),
      ...signing(execution),
    });
  }
  for (const addendum of sources.postEventAddenda) {
    if (addendum.status === "withdrawn") continue;
    documents.push({
      id: `post-event-${addendum.id}`,
      name: `Post-event addendum ${addendum.versionNumber}.pdf`,
      detail: "Charges and waivers after the event",
      href: links.postEventAddendum(addendum.id),
      ...signing(addendum),
    });
  }
  return documents.sort((left, right) => right.addedAt.localeCompare(left.addedAt));
}
