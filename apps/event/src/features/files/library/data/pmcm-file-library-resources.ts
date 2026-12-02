import { defineResource } from "@prism/portal-query";
import { fileRequirementsMatrixRepository } from "../../matrix/data/file-requirements-matrix-repository";
import { pmcmDocumentRepository } from "./pmcm-document-repository";

export const pmcmEventStoredFiles = defineResource({
  name: "pmcm.event-stored-files",
  fetch: (eventId: string) => pmcmDocumentRepository.list(eventId),
});

export const pmcmEventFileRequirements = defineResource({
  name: "pmcm.event-file-requirements",
  fetch: (eventId: string) => fileRequirementsMatrixRepository.load(eventId),
});
