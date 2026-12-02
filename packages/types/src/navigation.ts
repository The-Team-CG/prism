const NAVIGATION_ORIGIN = "https://prism.invalid";

const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;

export function safeNextPath(raw: string | null | undefined, defaultPath: string): string {
  if (typeof raw !== "string") return defaultPath;
  if (!raw.startsWith("/") || raw.startsWith("//")) return defaultPath;
  if (raw.includes("\\") || CONTROL_CHARACTER.test(raw)) return defaultPath;

  const resolved = new URL(raw, NAVIGATION_ORIGIN);
  if (resolved.origin !== NAVIGATION_ORIGIN) return defaultPath;
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

export function privacyNoticePath(nextPath: string): string {
  return `/privacy?next=${encodeURIComponent(nextPath)}`;
}
