import type { PrismEventGameKind } from "@prism/types";

/** The four colours of the P.R.I.S.M. mark, which give each kind of game its tile. */
export const MARK_COLOURS = { orange: "#f06030", blue: "#40a0d0", violet: "#905fa0", magenta: "#e0307a" } as const;
export type MarkColour = keyof typeof MARK_COLOURS;

export type GameLookIcon =
  | "word" | "trivia" | "bingo" | "picture" | "wheel" | "choice" | "team" | "split"
  | "rather" | "spot" | "poll" | "cloud" | "qa" | "deck";

export interface GameLook {
  label: string;
  icon: GameLookIcon;
  colour: MarkColour;
}

/** How each kind of game looks on a tile: its name in plain words, an icon, and a mark colour by family. */
const LOOKS: Record<PrismEventGameKind, GameLook> = {
  "word-scramble": { label: "Word scramble", icon: "word", colour: "orange" },
  "guess-picture": { label: "Guess the picture", icon: "picture", colour: "orange" },
  "guess-picture-solo": { label: "Guess the picture", icon: "picture", colour: "orange" },
  "spot-the-difference": { label: "Spot the difference", icon: "spot", colour: "orange" },
  "live-trivia": { label: "Live trivia", icon: "trivia", colour: "blue" },
  "this-or-that": { label: "This or that", icon: "choice", colour: "blue" },
  "this-or-that-solo": { label: "This or that", icon: "choice", colour: "blue" },
  "would-you-rather": { label: "Would you rather", icon: "rather", colour: "blue" },
  bingo: { label: "Bingo", icon: "bingo", colour: "violet" },
  "family-feud": { label: "Family feud", icon: "team", colour: "violet" },
  "spin-wheel": { label: "Spin the wheel", icon: "wheel", colour: "violet" },
  "split-the-room": { label: "Split the room", icon: "split", colour: "magenta" },
  "live-poll": { label: "Live poll", icon: "poll", colour: "magenta" },
  "word-cloud": { label: "Word cloud", icon: "cloud", colour: "magenta" },
  "open-qa": { label: "Open Q&A", icon: "qa", colour: "magenta" },
  "presenter-deck": { label: "Presentation", icon: "deck", colour: "magenta" },
};

export function gameLook(kind: PrismEventGameKind): GameLook {
  return LOOKS[kind];
}
