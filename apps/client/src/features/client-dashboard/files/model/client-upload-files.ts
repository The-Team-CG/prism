import { CLIENT_DOCUMENT_UPLOAD_EXTENSIONS, hasAcceptedUploadExtension, uploadExtensionsLabel } from "@prism/types";

export function uploadableClientFiles(selected: File[], requirementKey?: string): { files: File[]; unsupportedMessage: string | null } {
  const unsupported = selected.filter((file) => !hasAcceptedUploadExtension(file.name, CLIENT_DOCUMENT_UPLOAD_EXTENSIONS));
  const accepted = selected.filter((file) => !unsupported.includes(file));
  const verb = unsupported.length === 1 ? "isn't an accepted file type" : "aren't accepted file types";
  return {
    files: requirementKey ? accepted.slice(0, 1) : accepted,
    unsupportedMessage: unsupported.length
      ? `${unsupported.map((file) => file.name).join(", ")} ${verb}. Upload ${uploadExtensionsLabel(CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)}.`
      : null,
  };
}
