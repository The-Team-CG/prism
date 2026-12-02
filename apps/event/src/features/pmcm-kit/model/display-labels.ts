import type { PrismEventOpsActorRole } from "@prism/types";


const ROLE_LABELS: Record<PrismEventOpsActorRole, string> = {
  "pmcm-admin": "PMCM administrator",
  coordinator: "Coordinator",
  client: "Client",
  supplier: "Supplier",
  guest: "Guest",
  system: "System",
  unknown: "Unknown",
};

const FLOORPLAN_SOURCE_LABELS: Record<string, string> = {
  client_preference: "Client preference",
  template: "PMCM template",
  blank: "Blank layout",
};

function sentenceCase(value: string): string {
  const words = value.replaceAll(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

export function roleLabel(role?: string | null): string {
  if (!role) return "—";
  const key = role.replaceAll("_", "-");
  return key in ROLE_LABELS ? ROLE_LABELS[key as PrismEventOpsActorRole] : sentenceCase(role);
}

export function floorplanSourceLabel(source?: string | null): string {
  if (!source) return "—";
  return FLOORPLAN_SOURCE_LABELS[source] ?? sentenceCase(source);
}

export function statusLabel(status?: string | null): string {
  if (!status) return "—";
  return sentenceCase(status);
}
