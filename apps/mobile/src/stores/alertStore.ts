import { create } from "zustand";
import type {
  CourtCallEventPayload,
  CourtCallUpdatedPayload,
  MatchFinishedPayload,
  MatchNearEndPayload,
  RoomSnapshot,
} from "@esmash/shared";
import { buildCourtCallFromSnapshot, snapshotAlertCandidates } from "../lib/alertReconcile";

export type AlertBannerKind =
  "near_end" | "match_started" | "court_freed" | "finished" | "court_call_expired";

export interface AlertBanner {
  id: string;
  kind: AlertBannerKind;
  title: string;
  body?: string;
  matchId?: string;
  roomId?: string;
}

export interface ReconcileResult {
  courtCalls: CourtCallEventPayload[];
  finished: MatchFinishedPayload[];
}

interface AlertState {
  currentUserId: string | null;
  courtCall: CourtCallEventPayload | null;
  finishedModal: MatchFinishedPayload | null;
  banners: AlertBanner[];
  seenKeys: Record<string, boolean>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  setCurrentUserId: (userId: string | null) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  enqueueCourtCall: (payload: CourtCallEventPayload) => boolean;
  updateCourtCall: (payload: CourtCallUpdatedPayload) => boolean;
  dismissCourtCall: () => void;
  enqueueFinished: (payload: MatchFinishedPayload) => boolean;
  dismissFinished: () => void;
  pushBanner: (key: string, banner: Omit<AlertBanner, "id">) => boolean;
  dismissBanner: (id: string) => void;
  reconcileSnapshot: (snapshot: RoomSnapshot) => ReconcileResult;
  resetAlerts: () => void;
}

export function courtCallKey(matchId: string, callAttempt: number): string {
  return `${matchId}:call:${callAttempt}`;
}

export function nearEndKey(matchId: string, setNumber: number): string {
  return `${matchId}:near_end:${setNumber}`;
}

export function finishedKey(matchId: string, status: "PENDING_CONFIRM" | "COMPLETED"): string {
  return `${matchId}:finished:${status}`;
}

function mergeFinished(
  current: MatchFinishedPayload,
  incoming: MatchFinishedPayload,
): MatchFinishedPayload {
  if (incoming.ratingBefore === undefined) return current;
  if (current.ratingBefore !== undefined && current.ratingAfter !== undefined) return current;
  return { ...current, ...incoming };
}

export const useAlertStore = create<AlertState>((set, get) => ({
  currentUserId: null,
  courtCall: null,
  finishedModal: null,
  banners: [],
  seenKeys: {},
  soundEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: true,

  setCurrentUserId: (currentUserId) => set({ currentUserId }),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),

  enqueueCourtCall: (payload) => {
    const key = courtCallKey(payload.matchId, payload.callAttempt);
    const state = get();
    if (state.seenKeys[key]) return false;
    if (
      state.courtCall?.matchId === payload.matchId &&
      state.courtCall.callAttempt === payload.callAttempt
    ) {
      return false;
    }
    set({
      courtCall: payload,
      seenKeys: { ...state.seenKeys, [key]: true },
    });
    return true;
  },

  updateCourtCall: (payload) => {
    const state = get();
    let expiredAdded = false;
    if (payload.expired) {
      const key = `${payload.matchId}:call_expired:${payload.callAttempt}`;
      if (!state.seenKeys[key]) {
        const missing =
          payload.missingPlayerNames && payload.missingPlayerNames.length > 0
            ? `Waiting on ${payload.missingPlayerNames.join(", ")}`
            : "Open the room to force launch, extend, or cancel.";
        set({
          banners: [
            ...state.banners,
            {
              id: key,
              kind: "court_call_expired",
              title: `${payload.courtLabel ?? "Court"} call expired`,
              body: missing,
              matchId: payload.matchId,
              roomId: payload.roomId,
            },
          ],
          seenKeys: { ...state.seenKeys, [key]: true },
        });
        expiredAdded = true;
      }
    }

    const current = get().courtCall;
    if (!current || current.matchId !== payload.matchId) return expiredAdded;
    if (payload.status !== "COURT_CALL") {
      set({ courtCall: null });
      return expiredAdded;
    }
    if (payload.callDeadline) {
      set({
        courtCall: {
          ...current,
          callAttempt: payload.callAttempt,
          callDeadline: payload.callDeadline,
          courtId: payload.courtId ?? current.courtId,
          courtLabel: payload.courtLabel ?? current.courtLabel,
        },
      });
    }
    return expiredAdded;
  },

  dismissCourtCall: () => {
    const current = get().courtCall;
    if (!current) return;
    const key = courtCallKey(current.matchId, current.callAttempt);
    set({
      courtCall: null,
      seenKeys: { ...get().seenKeys, [key]: true },
    });
  },

  enqueueFinished: (payload) => {
    const state = get();
    const key = finishedKey(payload.matchId, payload.status);
    const current = state.finishedModal;
    if (current && current.matchId === payload.matchId && current.status === payload.status) {
      set({ finishedModal: mergeFinished(current, payload) });
      return false;
    }
    if (state.seenKeys[key]) return false;

    const myId = state.currentUserId;
    const isPlayer = Boolean(myId && payload.playerUserIds?.includes(myId));
    if (isPlayer) {
      set({
        finishedModal: payload,
        seenKeys: { ...state.seenKeys, [key]: true },
      });
      return true;
    }

    const courtLabel = payload.courtLabel ?? "Court";
    const isCompleted = payload.status === "COMPLETED";
    const banner: AlertBanner = {
      id: key,
      kind: isCompleted ? "court_freed" : "finished",
      title: isCompleted ? `${courtLabel} is now free` : `${courtLabel} match finishing`,
      body: isCompleted
        ? "Match complete — next players get ready."
        : "Pending result confirmation.",
      matchId: payload.matchId,
      roomId: payload.roomId,
    };
    if (state.banners.some((entry) => entry.id === key)) return false;
    set({
      banners: [...state.banners, banner],
      seenKeys: { ...state.seenKeys, [key]: true },
    });
    return true;
  },

  dismissFinished: () => {
    const current = get().finishedModal;
    if (!current) return;
    const key = finishedKey(current.matchId, current.status);
    set({
      finishedModal: null,
      seenKeys: { ...get().seenKeys, [key]: true },
    });
  },

  pushBanner: (key, banner) => {
    const state = get();
    if (state.seenKeys[key]) return false;
    if (state.banners.some((entry) => entry.id === key)) return false;
    set({
      banners: [...state.banners, { ...banner, id: key }],
      seenKeys: { ...state.seenKeys, [key]: true },
    });
    return true;
  },

  dismissBanner: (id) => set({ banners: get().banners.filter((banner) => banner.id !== id) }),

  reconcileSnapshot: (snapshot) => {
    const state = get();
    const userId = state.currentUserId;
    const courtCalls: CourtCallEventPayload[] = [];
    const finished: MatchFinishedPayload[] = [];

    if (userId) {
      const candidates = snapshotAlertCandidates(snapshot, userId);
      for (const call of candidates.courtCalls) {
        if (get().enqueueCourtCall(call)) courtCalls.push(call);
      }
      for (const payload of candidates.finished) {
        if (get().enqueueFinished(payload)) finished.push(payload);
      }
      const current = get().courtCall;
      if (
        current &&
        current.roomId === snapshot.id &&
        !candidates.activeCourtCallMatchIds.has(current.matchId)
      ) {
        set({ courtCall: null });
      }
      const match = (snapshot.matches ?? []).find((m) => m.id === current?.matchId);
      const myPlayer = match?.players.find((p) => p.userId === userId);
      if (match && match.status === "COURT_CALL" && myPlayer?.lockedInAt) {
        set({ courtCall: null });
      }
    }

    const current = get().courtCall;
    if (current) {
      const match = (snapshot.matches ?? []).find((m) => m.id === current.matchId);
      if (match && match.status === "COURT_CALL") {
        const fresh = buildCourtCallFromSnapshot(snapshot, match);
        set({
          courtCall: {
            ...current,
            callAttempt: fresh.callAttempt,
            callDeadline: fresh.callDeadline,
            courtLabel: fresh.courtLabel,
            players: fresh.players,
          },
        });
      }
    }

    return { courtCalls, finished };
  },

  resetAlerts: () =>
    set({
      currentUserId: null,
      courtCall: null,
      finishedModal: null,
      banners: [],
      seenKeys: {},
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: true,
    }),
}));

export function enqueueNearEnd(payload: MatchNearEndPayload): boolean {
  const store = useAlertStore.getState();
  const key = nearEndKey(payload.matchId, payload.setNumber);
  const courtLabel = payload.courtLabel ?? "Court";
  return store.pushBanner(key, {
    kind: "near_end",
    title: `${courtLabel} is nearing the end`,
    body: `Set ${payload.setNumber} · ${payload.team1Score}–${payload.team2Score} — get ready to play.`,
    matchId: payload.matchId,
    roomId: payload.roomId,
  });
}
