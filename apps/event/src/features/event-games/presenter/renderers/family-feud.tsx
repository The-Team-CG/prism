import type { PresenterRenderer } from "../presenter-types";
import { PresenterAnswerBoard, PresenterLeaderboard, PresenterPrompt } from "../presenter-blocks";

const FamilyFeudRenderer: PresenterRenderer = ({ state }) => {
  const round = state.currentRound;
  if (!round) return null;
  const revealed = state.status === "paused";
  const board = (round.answerBoard ?? []).map(({ answer, points }) => ({ answer: revealed ? answer : "", alternatives: [], points: revealed ? points : 0 }));

  return (
    <div className="space-y-10">
      <PresenterPrompt prompt={round.prompt} participantCount={revealed ? undefined : state.participantCount} answeredCount={revealed ? undefined : round.answeredCount} action={state.status === "live" ? "Answer on your phone" : null} compact={board.length > 0} />
      {board.length ? <PresenterAnswerBoard board={board} revealed={revealed} /> : null}
      {revealed && state.leaderboard.length ? <PresenterLeaderboard entries={state.leaderboard} title="Team standings" /> : null}
    </div>
  );
};

export default FamilyFeudRenderer;
