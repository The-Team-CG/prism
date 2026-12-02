import { clientStoredFilesRepository } from "../data/client-stored-files-repository";
import { downloadClientStoredFile } from "./client-stored-file-actions";

export type ClientArchiveEntry = { objectId: string; name: string; folder: string };

export function uniqueArchivePaths(entries: ClientArchiveEntry[]): string[] {
  const taken = new Set<string>();
  return entries.map(({ name, folder }) => {
    const safe = name.replace(/[\\/:*?"<>|]/g, "-");
    const dot = safe.lastIndexOf(".");
    const candidate = (count: number) => count === 1 ? `${folder}/${safe}`
      : dot > 0 ? `${folder}/${safe.slice(0, dot)} (${count})${safe.slice(dot)}` : `${folder}/${safe} (${count})`;
    let count = 1;
    while (taken.has(candidate(count).toLowerCase())) count += 1;
    const path = candidate(count);
    taken.add(path.toLowerCase());
    return path;
  });
}

export async function buildClientEventArchive(entries: ClientArchiveEntry[], onProgress: (done: number, total: number) => void) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const paths = uniqueArchivePaths(entries);
  const failed: string[] = [];
  for (const [index, entry] of entries.entries()) {
    onProgress(index, entries.length);
    try {
      const file = await downloadClientStoredFile(entry.objectId);
      zip.file(paths[index], file.blob);
    } catch {
      failed.push(entry.name);
    }
  }
  onProgress(entries.length, entries.length);
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { blob, failed };
}

export async function reuseClientStoredFile(sourceObjectId: string, eventId: string, attemptId: string, requirementKey?: string) {
  const copy = await clientStoredFilesRepository.copy(sourceObjectId, eventId, attemptId);
  if (requirementKey) await clientStoredFilesRepository.bindRequirementUpload(eventId, requirementKey, copy.id);
  return copy;
}
