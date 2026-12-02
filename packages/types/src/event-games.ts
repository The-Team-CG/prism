import type { PrismCursorPage } from "./event-ops.js";
import type {
  PrismEventGameBrandTheme,
  PrismEventGameKind,
  PrismJoinActiveMultiplayerGameSessionInput,
} from "./schemas/event-games-inputs.js";

export type PrismGameSessionStatus =
  | "scheduled"
  | "lobby"
  | "live"
  | "paused"
  | "completed"
  | "cancelled";

export type PrismEventGameEntryMode = "active" | "independent";
export type PrismEventGameDefinitionStatus = "draft" | "published" | "removed";

export const PRISM_EVENT_GAME_BRAND_THEMES: Record<
  PrismEventGameBrandTheme,
  { primaryColor: string; secondaryColor: string }
> = {
  prism: { primaryColor: "#312E81", secondaryColor: "#0F766E" },
  ocean: { primaryColor: "#164E63", secondaryColor: "#1D4ED8" },
  sunset: { primaryColor: "#7C2D12", secondaryColor: "#9A3412" },
  forest: { primaryColor: "#14532D", secondaryColor: "#166534" },
};

export interface PrismEventGameDefinition {
  id: string;
  eventId: string;
  slug: string;
  title: string;
  description?: string;
  instructions?: string;
  kind: PrismEventGameKind;
  entryMode: PrismEventGameEntryMode;
  status: PrismEventGameDefinitionStatus;
  version: number;
  config: Readonly<Record<string, unknown>>;
  availableFrom: string | null;
  availableUntil: string | null;
  configVersionId?: string;
  hasStartedSession?: boolean;
}

export interface PrismGameHostSession {
  id: string;
  eventId: string;
  gameId: string;
  configVersionId: string;
  configSnapshot: Readonly<Record<string, unknown>>;
  title: string;
  kind: PrismEventGameKind;
  entryMode: PrismEventGameEntryMode;
  status: PrismGameSessionStatus;
  scheduledStartAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

interface PrismGameHostCommandResultBase {
  eventId: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  resultId: string;
  requestReceiptId: string;
  transition: {
    beforeStatus: string | null;
    afterStatus: string | null;
    beforeVersion: number | null;
    afterVersion: number | null;
  };
}

export interface PrismGameHostPinIssueResult extends PrismGameHostCommandResultBase {
  resourceType: "session";
  action: "enable_joins";
  outcome: "joins_enabled";
  pin: string;
  expiresAt: string;
}

export interface PrismGameHostCommandTransitionResult extends PrismGameHostCommandResultBase {
  action: "start_session" | "pause_session" | "resume_session" | "end_session" | "cancel_session" | "disable_joins";
}

export type PrismGameHostCommandResult = PrismGameHostPinIssueResult | PrismGameHostCommandTransitionResult;

export interface PrismEventGameSummary {
  id: string;
  title: string;
  kind: PrismEventGameKind;
  description?: string;
  availableFrom: string | null;
  availableUntil: string | null;
}

export interface PrismEventGameLobbyBranding {
  theme: PrismEventGameBrandTheme;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
}

export interface PrismEventGameHostLobbyBranding extends PrismEventGameLobbyBranding {
  logoObjectId: string | null;
}

export interface PrismEventGameLobbyLogoUploadTicket {
  objectId: string;
  uploadUrl: string | null;
  expiresAt: string | null;
  alreadyStored: boolean;
}

export interface PrismEventGameMediaUploadTicket {
  objectId: string;
  uploadUrl: string | null;
  expiresAt: string | null;
  alreadyStored: boolean;
}

export interface PrismEventGameHostLobby {
  eventSlug: string;
  branding: PrismEventGameHostLobbyBranding;
}

export interface PrismEventGameLobby {
  eventId: string;
  eventSlug: string;
  eventName: string;
  branding: PrismEventGameLobbyBranding;
  games: PrismEventGameSummary[];
}

export interface PrismIndependentGameSessionStart {
  eventId: string;
  sessionId: string;
  game: Pick<PrismEventGameSummary, "title" | "kind">;
  status: "live";
  participantCredential: string;
}

export type { PrismJoinedMultiplayerGameSession } from "./schemas/event-games-inputs.js";

export type PrismJoinActiveMultiplayerGameInput = PrismJoinActiveMultiplayerGameSessionInput;

export interface PrismGameLeaderboardEntry {
  rank: number;
  label: string;
  score: number;
  teamLabel?: string;
  awardRecipient?:
    | { type: "participant"; participationGrantId: string }
    | { type: "team"; teamId: string };
}

export interface PrismGamePublicLeaderboardEntry {
  rank: number;
  label: string;
  score: number;
  teamLabel?: string;
}

export interface PrismGameHostState {
  eventId: string;
  sessionId: string;
  game: Pick<PrismEventGameSummary, "id" | "title" | "kind">;
  status: PrismGameSessionStatus;
  scheduledStartAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  serverTime?: string;
  participantCount: number;
  currentRound: {
    key: string;
    number: number;
    total: number;
    prompt: string;
    deadlineAt?: string | null;
    resultsOpen?: boolean;
    revealedAnswer?: string;
    options?: readonly string[];
    calledNumbers?: readonly number[];
    picture?: { mediaObjectId: string; stage: number; totalStages: number };
    answerBoard?: readonly { answer: string; alternatives: readonly string[]; points: number }[];
    pendingSubmissions?: readonly { id: string; roundNumber: number; response: string }[];
    pendingAnswers?: readonly { id: string; roundNumber: number; answer: string }[];
    approvedResponses?: readonly string[];
    answeredCount?: number;
  } | null;
  sessionResult?: PrismGameSessionResult | null;
  wheelOutcomes?: readonly PrismGameWheelOutcome[];
  aggregateResults?: Array<{ label: string; count: number }>;
  leaderboard: PrismGameLeaderboardEntry[];
}

export interface PrismEventGameAnalytics {
  eventId: string;
  totals: {
    gamesCreated: number;
    sessionsStarted: number;
    sessionsCompleted: number;
    distinctEventParticipants: number;
    participantJoins: number;
    roundsAnswered: number;
    completionRate: number;
  };
  sessions: Array<{
    sessionId: string;
    gameTitle: string;
    kind: PrismEventGameKind;
    status: PrismGameSessionStatus;
    participantJoins: number;
    roundsAnswered: number;
  }>;
  participationOverTime: Array<{
    date: string;
    participantJoins: number;
  }>;
}

export interface PrismEventGameMediaAuthorization {
  downloadUrl: string;
  expiresAt: string;
}

export interface PrismGamePublicState {
  sessionId: string;
  game: Pick<PrismEventGameSummary, "title" | "kind">;
  status: PrismGameSessionStatus;
  startedAt: string | null;
  serverTime?: string;
  currentRound: {
    key: string;
    number: number;
    total: number;
    deadlineAt?: string | null;
    resultsOpen?: boolean;
    revealedAnswer?: string;
  } | null;
  currentPrompt: string | null;
  participant: {
    participantAlias: string;
    hasSubmitted: boolean;
    hasVoted?: boolean;
    score: number | null;
    result?: PrismGameParticipantResult;
    roundOutcome?: PrismGameRoundOutcome;
    gameData?: PrismGameParticipantData;
  };
  sessionResult?: PrismGameSessionResult;
  leaderboard?: PrismGamePublicLeaderboardEntry[];
  aggregateResults: Array<{ label: string; count: number }>;
  approvedResponses?: readonly string[];
}

export type PrismGameParticipantData =
  | { kind: "live-trivia"; options: readonly string[] }
  | { kind: "bingo"; card: readonly (number | "FREE")[]; calledNumbers: readonly number[]; winPattern?: "line" | "full-card" }
  | { kind: "spin-wheel"; outcomes: readonly PrismGameWheelOutcome[] }
  | { kind: "guess-picture"; mediaObjectId: string; stage: number }
  | { kind: "word-scramble" }
  | { kind: "guess-picture-solo"; mediaObjectId: string; stage: number; totalStages: number }
  | {
    kind: "spot-the-difference";
    originalMediaObjectId: string;
    comparisonMediaObjectId: string;
    totalDifferences: number;
  }
  | { kind: "would-you-rather"; options: readonly string[]; aggregateResults: boolean }
  | { kind: "this-or-that-solo"; options: readonly string[] }
  | { kind: "this-or-that"; options: readonly string[] }
  | { kind: "family-feud"; teamLabel: string }
  | { kind: "split-the-room"; options: readonly string[]; maxResponseLength: number }
  | { kind: "live-poll"; options: readonly string[] }
  | { kind: "word-cloud"; maxResponseLength: number }
  | { kind: "open-qa"; maxResponseLength: number }
  | { kind: "presenter-deck"; roundType: "choice"; options: readonly string[] }
  | { kind: "presenter-deck"; roundType: "scale"; scaleMax: number }
  | { kind: "presenter-deck"; roundType: "word-cloud"; maxResponseLength: number };

export interface PrismGameRoundOutcome {
  isCorrect: boolean;
  points: number;
  answer?: string;
  streak?: number;
}

export interface PrismGameWheelOutcome {
  id: string;
  label: string;
  points: number;
}

export type PrismGameParticipantResult =
  | { kind: "singleplayer-choice"; option: string };

export interface PrismGameSessionResult {
  kind: "spin-wheel";
  outcomeId: string;
  label: string;
  points: number;
}

export type PrismGameResponseValue =
  | string
  | number
  | boolean
  | readonly string[]
  | Readonly<Record<string, string | number | boolean | readonly string[]>>;

export interface PrismGameSessionResponse {
  id: string;
  roundNumber: number;
  participantAlias: string;
  response: PrismGameResponseValue;
  moderationStatus: "pending" | "visible" | "hidden";
  scoreAwarded: number | null;
  submittedAt: string;
}

export interface PrismGameSessionResponsePage extends PrismCursorPage<PrismGameSessionResponse> {
  sessionId: string;
}

export interface PrismEventGameAward {
  id: string;
  sessionId: string;
  recipientType: "participant" | "team";
  recipientLabel: string;
  awardKind: "points" | "badge" | "prize";
  label: string;
  points: number | null;
  prizeReference: string | null;
  assignedAt: string;
}
