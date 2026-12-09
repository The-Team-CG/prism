function hasWordStarting(text: string, term: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(term));
}

export function comboboxMatchScore(label: string, search: string, keywords: string[] = []) {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.every((term) => hasWordStarting(label, term))) return 1;
  return terms.every((term) => hasWordStarting(label, term) || keywords.some((keyword) => hasWordStarting(keyword, term))) ? 0.5 : 0;
}
