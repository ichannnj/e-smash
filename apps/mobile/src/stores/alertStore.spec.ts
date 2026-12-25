import type {
  CourtCallEventPayload,
  MatchFinishedPayload,
  MatchNearEndPayload,
  MatchView,
  RoomSnapshot,
} from "@esmash/shared";
import { courtCallKey, enqueueNearEnd, finishedKey, nearEndKey, useAlertStore } from "./alertStore";

const NOW = new Date("2026-12-25T10:00:00.000Z");

function makePlayer(overrides: Partial<MatchView["players"][number]> = {}) {
  return {
    id: "mp1",
    matchId: "m1",
    userId: "u1",
    participantId: "pt1",
    team: 1,
    ratingBefore: 1200,
    ratingAfter: null,
    ratingDelta: null,
    lockedInAt: null,
    user: {
      id: "u1",
      displayName: "Ayu Player",
      avatarUrl: null,
      singlesRating: 1200,
      doublesRating: 1200,
    },
    ...overrides,
  };
}

function makeMatch(overrides: Partial<MatchView> = {}): MatchView {
  return {
    id: "m1",
    roomId: "r1",
    courtId: "c1",
    matchType: "SINGLES",
    format: "SINGLE_SET_21",
    status: "COURT_CALL",
    isQmOverridden: false,
    umpireUserId: null,
    winningTeam: null,
    setsJson: [],
    currentSet: 1,
    confirmDeadline: null,
    callDeadline: NOW.toISOString(),
    callAttempt: 1,
    currentSequence: 0,
    servingTeam: null,
    players: [makePlayer()],
    ...overrides,
  };
}

function makeSnapshot(matches: MatchView[]): RoomSnapshot {
  return {
    id: "r1",
    code: "ABC234",
    name: "Test Room",
    venueName: null,
    visibility: "PUBLIC",
    isRanked: true,
    defaultFormat: "SINGLE_SET_21",
    preferredType: "SINGLES",
    requireCourtCheckIn: true,
    status: "ACTIVE",
    hostUserId: "u-host",
    courts: [
      {
        id: "c1",
        roomId: "r1",
        label: "Court 1",
        sortOrder: 1,
        currentMatchId: null,
      },
    ],
    participants: [],
    matches,
  };
}

function makeCourtCall(overrides: Partial<CourtCallEventPayload> = {}): CourtCallEventPayload {
  return {
    matchId: "m1",
    roomId: "r1",
    courtId: "c1",
    courtLabel: "Court 1",
    callAttempt: 1,
    callDeadline: NOW.toISOString(),
    matchType: "SINGLES",
    format: "SINGLE_SET_21",
    players: [
      {
        participantId: "pt1",
        userId: "u1",
        team: 1,
        displayName: "Ayu Player",
        lockedInAt: null,
      },
    ],
    ...overrides,
  };
}

function makeFinished(overrides: Partial<MatchFinishedPayload> = {}): MatchFinishedPayload {
  return {
    matchId: "m1",
    roomId: "r1",
    courtId: "c1",
    courtLabel: "Court 1",
    status: "PENDING_CONFIRM",
    winningTeam: 1,
    setsJson: [{ setNumber: 1, team1Score: 21, team2Score: 18 }],
    currentSet: 1,
    playerUserIds: ["u1"],
    ...overrides,
  };
}

function makeNearEnd(overrides: Partial<MatchNearEndPayload> = {}): MatchNearEndPayload {
  return {
    matchId: "m1",
    roomId: "r1",
    courtId: "c1",
    courtLabel: "Court 1",
    setNumber: 1,
    team1Score: 18,
    team2Score: 12,
    matchType: "SINGLES",
    format: "SINGLE_SET_21",
    ...overrides,
  };
}

describe("alertStore", () => {
  beforeEach(() => {
    useAlertStore.getState().resetAlerts();
    useAlertStore.getState().setCurrentUserId("u1");
  });

  it("deduplicates court calls by match and call attempt", () => {
    const store = useAlertStore.getState();
    expect(store.enqueueCourtCall(makeCourtCall())).toBe(true);
    expect(useAlertStore.getState().enqueueCourtCall(makeCourtCall())).toBe(false);
    expect(useAlertStore.getState().courtCall?.matchId).toBe("m1");

    expect(useAlertStore.getState().courtCall).not.toBeNull();
    expect(useAlertStore.getState().seenKeys[courtCallKey("m1", 1)]).toBe(true);

    useAlertStore.getState().updateCourtCall({
      matchId: "m1",
      roomId: "r1",
      courtId: "c1",
      courtLabel: "Court 1",
      callAttempt: 1,
      status: "UP_NEXT",
      callDeadline: null,
    });
    expect(useAlertStore.getState().courtCall).toBeNull();
    expect(useAlertStore.getState().enqueueCourtCall(makeCourtCall({ callAttempt: 2 }))).toBe(true);
  });

  it("updates and extends active court calls, and reports expired notices once", () => {
    useAlertStore.getState().enqueueCourtCall(makeCourtCall());
    const extendedDeadline = new Date(NOW.getTime() + 30_000).toISOString();
    expect(
      useAlertStore.getState().updateCourtCall({
        matchId: "m1",
        roomId: "r1",
        courtId: "c1",
        courtLabel: "Court 1",
        callAttempt: 2,
        status: "COURT_CALL",
        callDeadline: extendedDeadline,
      }),
    ).toBe(false);
    expect(useAlertStore.getState().courtCall).toMatchObject({
      callAttempt: 2,
      callDeadline: extendedDeadline,
    });

    const expired = {
      matchId: "m1",
      roomId: "r1",
      courtId: "c1",
      courtLabel: "Court 1",
      callAttempt: 2,
      status: "COURT_CALL",
      expired: true,
      missingPlayerNames: ["Ayu Player"],
      callDeadline: extendedDeadline,
    };
    expect(useAlertStore.getState().updateCourtCall(expired)).toBe(true);
    expect(useAlertStore.getState().updateCourtCall(expired)).toBe(false);
    expect(useAlertStore.getState().banners).toHaveLength(1);
    expect(useAlertStore.getState().banners[0]!.kind).toBe("court_call_expired");
  });

  it("opens finished modal for players, merges rating updates, and banners spectators", () => {
    const store = useAlertStore.getState();
    expect(store.enqueueFinished(makeFinished())).toBe(true);
    expect(useAlertStore.getState().finishedModal?.status).toBe("PENDING_CONFIRM");

    expect(
      useAlertStore.getState().enqueueFinished(
        makeFinished({
          ratingBefore: 1200,
          ratingAfter: 1216,
          ratingDelta: 16,
        }),
      ),
    ).toBe(false);
    expect(useAlertStore.getState().finishedModal).toMatchObject({
      ratingBefore: 1200,
      ratingAfter: 1216,
      ratingDelta: 16,
    });

    expect(useAlertStore.getState().enqueueFinished(makeFinished({ status: "COMPLETED" }))).toBe(
      true,
    );
    expect(useAlertStore.getState().finishedModal?.status).toBe("COMPLETED");

    useAlertStore.getState().resetAlerts();
    useAlertStore.getState().setCurrentUserId("u9");
    expect(
      useAlertStore
        .getState()
        .enqueueFinished(
          makeFinished({ matchId: "m2", playerUserIds: ["u1"], status: "COMPLETED" }),
        ),
    ).toBe(true);
    expect(useAlertStore.getState().finishedModal).toBeNull();
    expect(useAlertStore.getState().banners[0]!.kind).toBe("court_freed");
    expect(useAlertStore.getState().seenKeys[finishedKey("m2", "COMPLETED")]).toBe(true);
  });

  it("deduplicates near-end banners per match and set", () => {
    expect(enqueueNearEnd(makeNearEnd())).toBe(true);
    expect(enqueueNearEnd(makeNearEnd())).toBe(false);
    expect(enqueueNearEnd(makeNearEnd({ setNumber: 2 }))).toBe(true);
    const ids = useAlertStore.getState().banners.map((banner) => banner.id);
    expect(ids).toEqual([nearEndKey("m1", 1), nearEndKey("m1", 2)]);
  });

  it("reconciles snapshots into newly accepted court calls and finished payloads", () => {
    const callSnapshot = makeSnapshot([makeMatch()]);
    const first = useAlertStore.getState().reconcileSnapshot(callSnapshot);
    expect(first.courtCalls).toHaveLength(1);
    expect(first.finished).toHaveLength(0);
    expect(useAlertStore.getState().courtCall?.matchId).toBe("m1");

    const second = useAlertStore.getState().reconcileSnapshot(callSnapshot);
    expect(second.courtCalls).toHaveLength(0);

    const lockedSnapshot = makeSnapshot([
      makeMatch({
        players: [makePlayer({ lockedInAt: NOW.toISOString() })],
      }),
    ]);
    useAlertStore.getState().reconcileSnapshot(lockedSnapshot);
    expect(useAlertStore.getState().courtCall).toBeNull();

    const finishedSnapshot = makeSnapshot([
      makeMatch({
        status: "PENDING_CONFIRM",
        courtId: "c1",
        players: [makePlayer({ ratingBefore: 1200, ratingAfter: 1210, ratingDelta: 10 })],
        setsJson: [{ setNumber: 1, team1Score: 21, team2Score: 15 }],
        winningTeam: 1,
      }),
    ]);
    const third = useAlertStore.getState().reconcileSnapshot(finishedSnapshot);
    expect(third.finished).toHaveLength(1);
    expect(third.finished[0]).toMatchObject({
      status: "PENDING_CONFIRM",
      ratingDelta: 10,
    });
  });

  it("resets preferences and user state on reset", () => {
    useAlertStore.getState().setSoundEnabled(false);
    useAlertStore.getState().setHapticsEnabled(false);
    useAlertStore.getState().setNotificationsEnabled(false);
    useAlertStore.getState().resetAlerts();
    expect(useAlertStore.getState()).toMatchObject({
      currentUserId: null,
      courtCall: null,
      finishedModal: null,
      banners: [],
      seenKeys: {},
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: true,
    });
  });
});
