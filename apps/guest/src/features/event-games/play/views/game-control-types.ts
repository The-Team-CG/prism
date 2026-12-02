import type { PrismGamePublicState, PrismSubmitEventGameActionInput } from "@prism/types";

export type SubmitGameAction = (action: PrismSubmitEventGameActionInput) => Promise<PrismGamePublicState | null>;
export type GameData = NonNullable<PrismGamePublicState["participant"]["gameData"]>;
export type GameDataOf<K extends GameData["kind"]> = Extract<GameData, { kind: K }>;

export interface GameControlProps {
  state: PrismGamePublicState;
  roundKey: string;
  canSubmit: boolean;
  busy: boolean;
  onSubmit: SubmitGameAction;
}

export function gameDataOf<K extends GameData["kind"]>(state: PrismGamePublicState, kind: K): GameDataOf<K> | null {
  const data = state.participant.gameData;
  return state.game.kind === kind && data?.kind === kind ? data as GameDataOf<K> : null;
}

export const GAME_PANEL = "rounded-3xl";

export const GAME_INPUT = "w-full rounded-2xl border-0 bg-white px-4 text-lg font-semibold text-[var(--prism-ink)] outline-none ring-[var(--prism-magenta)] placeholder:font-normal placeholder:text-[#a59aa1] focus-visible:ring-4 disabled:opacity-60";
