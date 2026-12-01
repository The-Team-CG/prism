import { defineResource } from "@prism/portal-query";
import { clientStoredFilesRepository } from "./client-stored-files-repository";

/** One event's stored files the client can see: their uploads and what PMCM shared. */
export const clientEventStoredFiles = defineResource({
  name: "client.event-stored-files",
  fetch: (eventId: string) => clientStoredFilesRepository.list(eventId),
});

/** One event's document requirements, client-safe. The event list reads it to count what each event still needs. */
export const clientEventFileRequirements = defineResource({
  name: "client.event-file-requirements",
  fetch: (eventId: string) => clientStoredFilesRepository.requirements(eventId),
});

/** The client's stored files across all of their events matching a file name, read in one request; "" lists the newest. */
export const clientStoredFileSearch = defineResource({
  name: "client.stored-file-search",
  fetch: (query: string, signal) => clientStoredFilesRepository.search(query, signal),
});

/** Every listed event's document requirements in one read, keyed by the sorted event ids; Files' start page reads it. */
export const clientAccountFileRequirements = defineResource({
  name: "client.account-file-requirements",
  fetch: (eventIds: string) =>
    Promise.all(eventIds.split(",").filter(Boolean).map(async (eventId) => ({ eventId, items: (await clientStoredFilesRepository.requirements(eventId)).items }))),
});

/** Every listed event's stored files in one read, keyed by the sorted event ids; Files' start page lists what PMCM sent from it. */
export const clientAccountStoredFiles = defineResource({
  name: "client.account-stored-files",
  fetch: (eventIds: string) => Promise.all(eventIds.split(",").filter(Boolean).map((eventId) => clientStoredFilesRepository.list(eventId))).then((lists) => lists.flat()),
});
