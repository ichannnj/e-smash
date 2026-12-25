import type {
  CourtCallEventPayload,
  MatchFinishedPayload,
  MatchView,
  RoomSnapshot,
} from "@esmash/shared";

const RECENT_COMPLETED_WINDOW_MS = 5 * 60_000;

function courtLabelFor(snapshot: RoomSnapshot, match: MatchView): string {
  return snapshot.courts.find((court) => court.id === match.courtId)?.label ?? "Court";
}

export function playerNameFor(
  snapshot: RoomSnapshot,
  match: MatchView,
  playerIndex: number,
): string {
  const player = match.players[playerIndex];
  if (!player) return "Player";
  if (player.user?.displayName) return player.user.displayName;
  const participant = snapshot.participants.find((p) => p.id === player.participantId);
  return participant?.guestName ?? "Guest";
}

export function buildCourtCallFromSnapshot(
  snapshot: RoomSnapshot,
  match: MatchView,
): CourtCallEventPayload {
  return {
    matchId: match.id,
    roomId: match.roomId,
    courtId: match.courtId ?? "",
    courtLabel: courtLabelFor(snapshot, match),
    callAttempt: match.callAttempt,
    callDeadline: match.callDeadline ?? new Date().toISOString(),
    matchType: match.matchType,
    format: match.format,
    players: match.players.map((player, index) => ({
      participantId: player.participantId,
      userId: player.userId,
      team: player.team,
      displayName: playerNameFor(snapshot, match, index),
      lockedInAt: player.lockedInAt,
    })),
  };
}

export function buildFinishedFromSnapshot(
  snapshot: RoomSnapshot,
  match: MatchView,
  currentUserId: string,
): MatchFinishedPayload | null {
  const player = match.players.find((entry) => entry.userId === currentUserId);
  if (!player) return null;
  return {
    matchId: match.id,
    roomId: match.roomId,
    courtId: match.courtId,
    courtLabel: courtLabelFor(snapshot, match),
    status: match.status === "PENDING_CONFIRM" ? "PENDING_CONFIRM" : "COMPLETED",
    winningTeam: match.winningTeam,
    setsJson: match.setsJson,
    currentSet: match.currentSet,
    playerUserIds: match.players
      .map((entry) => entry.userId)
      .filter((id): id is string => id !== null),
    ratingBefore: player.ratingBefore,
    ratingAfter: player.ratingAfter,
    ratingDelta: player.ratingDelta,
  };
}

export function snapshotAlertCandidates(
  snapshot: RoomSnapshot,
  currentUserId: string,
  now = Date.now(),
): {
  courtCalls: CourtCallEventPayload[];
  finished: MatchFinishedPayload[];
  activeCourtCallMatchIds: Set<string>;
} {
  const courtCalls: CourtCallEventPayload[] = [];
  const finished: MatchFinishedPayload[] = [];
  const activeCourtCallMatchIds = new Set<string>();

  for (const match of snapshot.matches ?? []) {
    const myPlayer = match.players.find((player) => player.userId === currentUserId);
    if (match.status === "COURT_CALL") {
      activeCourtCallMatchIds.add(match.id);
      if (myPlayer && !myPlayer.lockedInAt) {
        courtCalls.push(buildCourtCallFromSnapshot(snapshot, match));
      }
      continue;
    }
    if (!myPlayer) continue;
    if (match.status === "PENDING_CONFIRM") {
      const payload = buildFinishedFromSnapshot(snapshot, match, currentUserId);
      if (payload) finished.push(payload);
      continue;
    }
    if (match.status === "COMPLETED") {
      const completedAt = (match as MatchView & { completedAt?: string | null }).completedAt;
      if (completedAt && now - new Date(completedAt).getTime() > RECENT_COMPLETED_WINDOW_MS) {
        continue;
      }
      const payload = buildFinishedFromSnapshot(snapshot, match, currentUserId);
      if (payload) finished.push(payload);
    }
  }

  return { courtCalls, finished, activeCourtCallMatchIds };
}
