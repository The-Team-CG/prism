export type PrismPortalApp = "client" | "supplier" | "guest" | "event";

export function portalUrlFor(
  app: PrismPortalApp,
  env: Record<string, string | undefined>,
): string {
  const name = `NEXT_PUBLIC_${app.toUpperCase()}_PORTAL_URL`;
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}
