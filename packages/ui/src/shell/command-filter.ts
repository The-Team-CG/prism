export function substringCommandFilter(value: string, search: string): number {
  const haystack = value.toLowerCase();
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => haystack.includes(word)) ? 1 : 0;
}
