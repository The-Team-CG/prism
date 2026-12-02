import { Children, type ReactNode } from "react";
import type { PrismGameHostState } from "@prism/types";
import { GameChoiceGrid } from "@prism/ui/event-games";
import { PresenterPrompt } from "../presenter-blocks";

export function AudienceSlide({ state, showResults, options, emptyNote, children }: {
  state: PrismGameHostState;
  showResults: boolean;
  options?: readonly string[];
  emptyNote: string;
  children?: ReactNode;
}) {
  const round = state.currentRound;
  if (!round) return null;
  if (!showResults) {
    if (state.status !== "live") return null;
    return (
      <div className="space-y-10">
        <PresenterPrompt prompt={round.prompt} participantCount={state.participantCount} answeredCount={round.answeredCount} compact={Boolean(options?.length)} />
        {options?.length ? <GameChoiceGrid size="stage" options={options} /> : null}
      </div>
    );
  }
  return (
    <div className="space-y-10">
      <PresenterPrompt prompt={round.prompt} compact />
      {Children.toArray(children).length ? children : <p className="py-8 text-center text-3xl text-white/70">{emptyNote}</p>}
    </div>
  );
}
