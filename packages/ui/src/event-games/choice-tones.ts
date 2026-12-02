export interface GameChoiceTone {
  letter: string;
  fill: string;
  ring: string;
}

const TONES: readonly GameChoiceTone[] = [
  { letter: "A", fill: "bg-[var(--prism-magenta)]", ring: "ring-[var(--prism-magenta)]" },
  { letter: "B", fill: "bg-[var(--prism-info)]", ring: "ring-[var(--prism-info)]" },
  { letter: "C", fill: "bg-[var(--prism-orange-deep)]", ring: "ring-[var(--prism-orange-deep)]" },
  { letter: "D", fill: "bg-[var(--prism-teal)]", ring: "ring-[var(--prism-teal)]" },
  { letter: "E", fill: "bg-[var(--prism-ink-soft)]", ring: "ring-[var(--prism-ink-soft)]" },
  { letter: "F", fill: "bg-[var(--prism-magenta-deep)]", ring: "ring-[var(--prism-magenta-deep)]" },
];

export function gameChoiceTone(index: number): GameChoiceTone {
  return TONES[((index % TONES.length) + TONES.length) % TONES.length]!;
}

export const GAME_CHOICE_COLOURS: readonly string[] = [
  "var(--prism-magenta)", "var(--prism-info)", "var(--prism-orange-deep)",
  "var(--prism-teal)", "var(--prism-ink-soft)", "var(--prism-magenta-deep)",
];
