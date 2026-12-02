export function planningWriteRefusal(event: { archived: boolean; status: string }, action: string): string | null {
  if (event.archived || event.status === 'archived') return `Archived events cannot ${action}`;
  if (event.status === 'cancelled') return `Cancelled events cannot ${action}`;
  return null;
}
