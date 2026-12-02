export function countNavBadge(count: number | undefined, singular: string, plural = `${singular}s`): { badge: string | number; badgeLabel: string } | undefined {
  if (!count) return undefined;
  return { badge: count > 99 ? "99+" : count, badgeLabel: `${count} ${count === 1 ? singular : plural}` };
}
