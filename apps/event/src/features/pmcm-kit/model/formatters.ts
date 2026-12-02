import { formatPortalDate } from "@prism/ui/format-date";

export function humanizeToken(value: string): string {
  return value.replaceAll("_", " ");
}

export function formatShortDate(value?: string | null): string {
  return formatPortalDate(value, value || "No date");
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function sessionDeviceLabel(device?: string | null): string {
  const value = device?.trim();
  return value && value.toLowerCase() !== "unknown" ? value : "Unknown device";
}
