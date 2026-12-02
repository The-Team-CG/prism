import { defineResource } from "@prism/portal-query";
import { clientStoredFilesRepository } from "./client-stored-files-repository";

export const clientEventStoredFiles = defineResource({
  name: "client.event-stored-files",
  fetch: (eventId: string) => clientStoredFilesRepository.list(eventId),
});

export const clientEventFileRequirements = defineResource({
  name: "client.event-file-requirements",
  fetch: (eventId: string) => clientStoredFilesRepository.requirements(eventId),
});

export const clientStoredFileSearch = defineResource({
  name: "client.stored-file-search",
  fetch: (query: string, signal) => clientStoredFilesRepository.search(query, signal),
});

export const clientAccountFileRequirements = defineResource({
  name: "client.account-file-requirements",
  fetch: (eventIds: string) =>
    Promise.all(eventIds.split(",").filter(Boolean).map(async (eventId) => ({ eventId, items: (await clientStoredFilesRepository.requirements(eventId)).items }))),
});

export const clientAccountStoredFiles = defineResource({
  name: "client.account-stored-files",
  fetch: (eventIds: string) => Promise.all(eventIds.split(",").filter(Boolean).map((eventId) => clientStoredFilesRepository.list(eventId))).then((lists) => lists.flat()),
});
