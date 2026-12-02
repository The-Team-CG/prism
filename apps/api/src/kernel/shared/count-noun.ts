/** "1 task", "3 tasks": a count with its noun in the right number, for text people read. */
export function countNoun(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
