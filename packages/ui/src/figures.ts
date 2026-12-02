export function isZeroFigure(value: unknown): boolean {
  if (value === 0) return true;
  if (typeof value !== "string") return false;
  const text = value.trim();
  return text === "" || text === "—" || text === "-" || /^[^\d-]*0+([.,]0+)?$/.test(text);
}
