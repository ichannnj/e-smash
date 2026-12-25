import type {
  CourtCallEventPayload,
  MatchFinishedPayload,
  MatchNearEndPayload,
} from "@esmash/shared";

export type PushAlertData = {
  kind: string;
  matchId?: string;
  roomId?: string;
  callAttempt?: string;
};

export interface PushAlertPayload {
  title: string;
  body: string;
  data: PushAlertData;
  categoryIdentifier?: string;
  channelId: string;
}

const DEFAULT_CHANNEL_ID = "court-call";

function teamsSummary(players: CourtCallEventPayload["players"]): string {
  const team = (index: number) => {
    const names = players
      .filter((player) => player.team === index)
      .map((player) => player.displayName.split(" ")[0]);
    return names.length > 0 ? names.join(" & ") : `Team ${index}`;
  };
  return `${team(1)} vs ${team(2)}`;
}

function setsSummary(sets: MatchFinishedPayload["setsJson"]): string {
  return sets.map((set) => `${set.team1Score}-${set.team2Score}`).join(" · ");
}

function ratingSummary(payload: MatchFinishedPayload): string {
  if (payload.ratingAfter === undefined || payload.ratingAfter === null) return "";
  const delta = payload.ratingDelta;
  if (delta === undefined || delta === null) return `Rating ${payload.ratingAfter}`;
  const sign = delta >= 0 ? "+" : "";
  return `Rating ${sign}${delta} → ${payload.ratingAfter}`;
}

function winnerSummary(payload: MatchFinishedPayload): string {
  return payload.winningTeam === 1 || payload.winningTeam === 2
    ? `Team ${payload.winningTeam} wins`
    : "Match complete";
}

export function buildCourtCallPushAlert(payload: CourtCallEventPayload): PushAlertPayload {
  return {
    title: `${payload.courtLabel} · Court Call`,
    body: `${teamsSummary(payload.players)} — Lock In now`,
    data: {
      kind: "court_call",
      matchId: payload.matchId,
      roomId: payload.roomId,
      callAttempt: String(payload.callAttempt),
    },
    categoryIdentifier: "COURT_CALL",
    channelId: DEFAULT_CHANNEL_ID,
  };
}

export function buildNearEndPushAlert(payload: MatchNearEndPayload): PushAlertPayload {
  const courtLabel = payload.courtLabel ?? "Court";
  return {
    title: `${courtLabel} is nearing the end`,
    body: `Set ${payload.setNumber} · ${payload.team1Score}–${payload.team2Score} — get ready to play.`,
    data: {
      kind: "near_end",
      matchId: payload.matchId,
      roomId: payload.roomId,
    },
    channelId: DEFAULT_CHANNEL_ID,
  };
}

export function buildFinishedPushAlert(payload: MatchFinishedPayload): PushAlertPayload {
  const isPending = payload.status === "PENDING_CONFIRM";
  const courtLabel = payload.courtLabel ?? "Court";
  const title = isPending
    ? `${courtLabel} · Match Complete`
    : `${courtLabel} · ${winnerSummary(payload)}`;
  const body = [setsSummary(payload.setsJson), ratingSummary(payload)].filter(Boolean).join(" · ");
  return {
    title,
    body,
    data: {
      kind: isPending ? "finished_pending" : "finished_completed",
      matchId: payload.matchId,
      roomId: payload.roomId,
    },
    channelId: DEFAULT_CHANNEL_ID,
  };
}
