export function formatManilaTime(value: Date): string {
  return value.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
}
