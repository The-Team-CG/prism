export type NamedGuest = { id: string; name: string };

export function matchLegacyGuests(legacy: readonly NamedGuest[], roster: readonly NamedGuest[]): Map<string, string> {
  const unclaimed = new Map<string, string[]>();
  for (const guest of roster) unclaimed.set(guest.name.trim(), [...(unclaimed.get(guest.name.trim()) ?? []), guest.id]);
  const matches = new Map<string, string>();
  for (const guest of legacy) {
    const rosterId = unclaimed.get(guest.name.trim())?.shift();
    if (rosterId) matches.set(guest.id, rosterId);
  }
  return matches;
}
