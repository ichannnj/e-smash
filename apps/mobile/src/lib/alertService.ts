import { AppState, Platform } from "react-native";
import type {
  CourtCallEventPayload,
  CourtCallUpdatedPayload,
  CourtMatchStartedPayload,
  MatchFinishedPayload,
  MatchNearEndPayload,
  RoomSnapshot,
} from "@esmash/shared";
import { apiFetch } from "./api";
import { attachWebAudioUnlock, playAlertChime, releaseAlertAudio } from "./alertAudio";
import {
  restoreWebDocumentTitle,
  scheduleNativeNotification,
  setupNativeNotifications,
  showWebNotification,
  teardownNativeNotifications,
  type AlertNotificationPayload,
} from "./alertNotifications";
import { hapticMediumImpact, hapticSuccess, hapticWarning } from "./haptics";
import { enqueueNearEnd, useAlertStore } from "../stores/alertStore";

export {
  getWebNotificationPermission,
  requestWebNotificationPermission,
} from "./alertNotifications";

function isBackgrounded(): boolean {
  return AppState.currentState !== "active";
}

function playChimeIfEnabled(): void {
  if (useAlertStore.getState().soundEnabled) playAlertChime();
}

function hapticIfEnabled(kind: "warning" | "success" | "medium"): void {
  if (!useAlertStore.getState().hapticsEnabled) return;
  if (kind === "warning") void hapticWarning();
  else if (kind === "success") void hapticSuccess();
  else void hapticMediumImpact();
}

function notifyBackground(payload: AlertNotificationPayload): void {
  if (!useAlertStore.getState().notificationsEnabled) return;
  if (Platform.OS === "web") {
    showWebNotification(payload);
    return;
  }
  void scheduleNativeNotification(payload);
}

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

function presentCourtCall(payload: CourtCallEventPayload): void {
  const userId = useAlertStore.getState().currentUserId;
  if (!userId || !payload.players.some((player) => player.userId === userId)) return;
  const title = `${payload.courtLabel} · Court Call`;
  const body = `${teamsSummary(payload.players)} — Lock In now`;
  if (isBackgrounded()) {
    notifyBackground({
      title,
      body,
      data: {
        kind: "court_call",
        matchId: payload.matchId,
        roomId: payload.roomId,
        callAttempt: payload.callAttempt,
      },
      categoryIdentifier: "COURT_CALL",
    });
    if (Platform.OS === "web") playChimeIfEnabled();
    hapticIfEnabled("warning");
    return;
  }
  playChimeIfEnabled();
  hapticIfEnabled("warning");
}

export function handleCourtCallEvent(payload: CourtCallEventPayload): void {
  if (useAlertStore.getState().enqueueCourtCall(payload)) {
    presentCourtCall(payload);
  }
}

export function handleCourtCallUpdatedEvent(payload: CourtCallUpdatedPayload): void {
  const expiredAdded = useAlertStore.getState().updateCourtCall(payload);
  if (!expiredAdded) return;
  const courtLabel = payload.courtLabel ?? "Court";
  const missing =
    payload.missingPlayerNames && payload.missingPlayerNames.length > 0
      ? `Waiting on ${payload.missingPlayerNames.join(", ")}`
      : "Open the room to force launch, extend, or cancel.";
  if (isBackgrounded()) {
    notifyBackground({
      title: `${courtLabel} call expired`,
      body: missing,
      data: { kind: "court_call_expired", matchId: payload.matchId, roomId: payload.roomId },
    });
    if (Platform.OS === "web") playChimeIfEnabled();
    hapticIfEnabled("warning");
    return;
  }
  playChimeIfEnabled();
  hapticIfEnabled("warning");
}

function presentNearEnd(payload: MatchNearEndPayload): void {
  const courtLabel = payload.courtLabel ?? "Court";
  const title = `${courtLabel} is nearing the end`;
  const body = `Set ${payload.setNumber} · ${payload.team1Score}–${payload.team2Score} — get ready to play.`;
  if (isBackgrounded()) {
    notifyBackground({
      title,
      body,
      data: { kind: "near_end", matchId: payload.matchId, roomId: payload.roomId },
    });
    if (Platform.OS === "web") playChimeIfEnabled();
    hapticIfEnabled("medium");
    return;
  }
  playChimeIfEnabled();
  hapticIfEnabled("medium");
}

export function handleNearEndEvent(payload: MatchNearEndPayload): void {
  if (enqueueNearEnd(payload)) presentNearEnd(payload);
}

function presentFinished(payload: MatchFinishedPayload): void {
  const isPending = payload.status === "PENDING_CONFIRM";
  const courtLabel = payload.courtLabel ?? "Court";
  const title = isPending
    ? `${courtLabel} · Match Complete`
    : `${courtLabel} · ${winnerSummary(payload)}`;
  const bodyParts = [setsSummary(payload.setsJson), ratingSummary(payload)].filter(Boolean);
  const body = bodyParts.join(" · ");
  if (isBackgrounded()) {
    notifyBackground({
      title,
      body,
      data: {
        kind: isPending ? "finished_pending" : "finished_completed",
        matchId: payload.matchId,
        roomId: payload.roomId,
      },
    });
    if (Platform.OS === "web") playChimeIfEnabled();
    hapticIfEnabled("success");
    return;
  }
  playChimeIfEnabled();
  hapticIfEnabled("success");
}

export function handleFinishedEvent(payload: MatchFinishedPayload): void {
  if (useAlertStore.getState().enqueueFinished(payload)) {
    presentFinished(payload);
  }
}

export function handleMatchStartedEvent(payload: CourtMatchStartedPayload): void {
  const state = useAlertStore.getState();
  const userId = state.currentUserId;
  if (!userId || !payload.playerUserIds?.includes(userId)) return;
  const pushed = state.pushBanner(`${payload.matchId}:started`, {
    kind: "match_started",
    title: `Match Started on ${payload.courtLabel} — Go Play!`,
    body: "Your match is live. Head to the court now.",
    matchId: payload.matchId,
    roomId: payload.roomId,
  });
  if (!pushed) return;
  if (isBackgrounded()) {
    notifyBackground({
      title: `Match Started on ${payload.courtLabel}`,
      body: "Your match is live. Head to the court now.",
      data: { kind: "match_started", matchId: payload.matchId, roomId: payload.roomId },
    });
    if (Platform.OS === "web") playChimeIfEnabled();
    hapticIfEnabled("success");
    return;
  }
  playChimeIfEnabled();
  hapticIfEnabled("success");
}

export function reconcileSnapshotAlerts(snapshot: RoomSnapshot): void {
  const { courtCalls, finished } = useAlertStore.getState().reconcileSnapshot(snapshot);
  for (const call of courtCalls) presentCourtCall(call);
  for (const payload of finished) presentFinished(payload);
}

async function lockInFromNotification(matchId: string): Promise<void> {
  try {
    await apiFetch(`/matches/${matchId}/lock-in`, { method: "POST" });
    const state = useAlertStore.getState();
    if (state.courtCall?.matchId === matchId) {
      state.dismissCourtCall();
    }
  } catch {
    // The foreground modal remains available if the background action fails.
  }
}

let pendingNotificationRoute: string | null = null;
let notificationRouteHandler: ((route: string) => boolean | void) | null = null;

export function consumePendingNotificationRoute(): string | null {
  const route = pendingNotificationRoute;
  pendingNotificationRoute = null;
  return route;
}

function openNotificationRoute(route: string): void {
  if (notificationRouteHandler) {
    const handled = notificationRouteHandler(route);
    if (handled !== false) return;
  }
  pendingNotificationRoute = route;
}

export function setupAlertInfrastructure(
  onNotificationRoute?: (route: string) => boolean | void,
): () => void {
  notificationRouteHandler = onNotificationRoute ?? null;
  const detachWebAudio = attachWebAudioUnlock();
  void setupNativeNotifications(
    (matchId) => void lockInFromNotification(matchId),
    (route) => openNotificationRoute(route),
  );
  return () => {
    notificationRouteHandler = null;
    detachWebAudio();
    teardownNativeNotifications();
    releaseAlertAudio();
  };
}

export function restoreAlertTitle(): void {
  restoreWebDocumentTitle();
}
