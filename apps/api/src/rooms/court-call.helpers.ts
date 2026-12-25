import type {
  CourtCallEventPayload,
  CourtMatchStartedPayload,
  MatchFinishedPayload,
} from "@esmash/shared";
import { WS_EVENTS } from "@esmash/shared";
import type { MatchFormat, MatchStatus, MatchType } from "@prisma/client";
import type { RoomsGateway } from "./rooms.gateway";

export const COURT_CALL_TIMEOUT_MS = 60_000;
export const COURT_CALL_EXTEND_MS = 30_000;
export const COURT_LOCK_TTL_MS = 5_000;

export function courtLockKey(courtId: string): string {
  return `lock:court:${courtId}`;
}

export interface CourtCallPlayerInput {
  participantId: string;
  userId: string | null;
  team: number;
  lockedInAt: Date | null;
  user?: { displayName: string } | null;
  participant?: { guestName?: string | null } | null;
}

export interface CourtCallMatchInput {
  id: string;
  roomId: string;
  courtId: string | null;
  matchType: MatchType | string;
  format: MatchFormat | string;
  callAttempt: number;
  callDeadline: Date | null;
  players: CourtCallPlayerInput[];
}

export function playerDisplayName(player: CourtCallPlayerInput): string {
  return player.user?.displayName ?? player.participant?.guestName ?? "Guest";
}

export function eligibleHumanPlayers(match: { players: CourtCallPlayerInput[] }): number {
  return match.players.filter((player) => player.userId !== null).length;
}

export function lockedInHumanPlayers(match: { players: CourtCallPlayerInput[] }): number {
  return match.players.filter((player) => player.userId !== null && player.lockedInAt !== null)
    .length;
}

export function buildCourtCallPayload(
  match: CourtCallMatchInput,
  courtLabel: string,
  callAttempt: number,
  callDeadline: Date,
  guestAutoLockedAt?: Date,
): CourtCallEventPayload {
  return {
    matchId: match.id,
    roomId: match.roomId,
    courtId: match.courtId ?? "",
    courtLabel,
    callAttempt,
    callDeadline: callDeadline.toISOString(),
    matchType: match.matchType,
    format: match.format,
    players: match.players.map((player) => ({
      participantId: player.participantId,
      userId: player.userId,
      team: player.team,
      displayName: playerDisplayName(player),
      lockedInAt:
        player.lockedInAt?.toISOString() ??
        (player.userId === null && guestAutoLockedAt ? guestAutoLockedAt.toISOString() : null),
    })),
  };
}

export function buildMatchFinishedPayload(
  match: {
    id: string;
    roomId: string;
    courtId: string | null;
    status: MatchStatus;
    winningTeam: number | null;
    setsJson: unknown;
    currentSet: number;
    players: Array<{
      userId: string | null;
      ratingBefore?: number;
      ratingAfter?: number | null;
      ratingDelta?: number | null;
    }>;
  },
  status: MatchFinishedPayload["status"],
  courtLabel: string | null,
  extra?: { ratingBefore?: number; ratingAfter?: number | null; ratingDelta?: number | null },
): MatchFinishedPayload {
  const sets = Array.isArray(match.setsJson)
    ? (match.setsJson as MatchFinishedPayload["setsJson"])
    : [];
  return {
    matchId: match.id,
    roomId: match.roomId,
    courtId: match.courtId,
    courtLabel,
    status,
    winningTeam: match.winningTeam,
    setsJson: sets,
    currentSet: match.currentSet,
    playerUserIds: match.players
      .map((player) => player.userId)
      .filter((userId): userId is string => userId !== null),
    ...(extra ?? {}),
  };
}

export function emitMatchStarted(
  gateway: RoomsGateway,
  match: {
    id: string;
    roomId: string;
    courtId: string | null;
    matchType: MatchType | string;
    format: MatchFormat | string;
    players: Array<{ userId: string | null }>;
  },
  courtId: string,
  courtLabel: string,
): void {
  const payload: CourtMatchStartedPayload = {
    matchId: match.id,
    roomId: match.roomId,
    courtId,
    courtLabel,
    matchType: match.matchType as MatchType,
    format: match.format as MatchFormat,
    playerUserIds: match.players
      .map((player) => player.userId)
      .filter((userId): userId is string => userId !== null),
  };
  gateway.emitToRoom(match.roomId, WS_EVENTS.SERVER.COURT_MATCH_STARTED, payload);
  for (const userId of new Set(payload.playerUserIds ?? [])) {
    gateway.emitToUser(userId, WS_EVENTS.SERVER.COURT_MATCH_STARTED, payload);
  }
}
