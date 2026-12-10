import type { PrismPrivacyExportBundle } from "@prism/types";
import { saveFile } from "@prism/ui/save-file";

export function privacyExportFileName(bundle: PrismPrivacyExportBundle) {
  return `privacy-export-${bundle.requestId}.json`;
}

export function privacyExportJson(bundle: PrismPrivacyExportBundle) {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}

export function downloadPrivacyExportBundle(bundle: PrismPrivacyExportBundle) {
  saveFile({ blob: new Blob([privacyExportJson(bundle)], { type: "application/json" }), fileName: privacyExportFileName(bundle) });
}
