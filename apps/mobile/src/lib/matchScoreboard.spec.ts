import { activeSetScore, isConfirmUrgent, teamDisplayName } from "./matchScoreboard";
import type { MatchView } from "@esmash/shared";

const baseMatch: MatchView = {
  id: "m1",
  roomId: "r1",
  courtId: null,
  matchType: "DOUBLES",
  format: "SINGLE_SET_21",
  status: "LIVE",
  isQmOverridden: false,
  umpireUserId: null,
  winningTeam: null,
  setsJson: [{ setNumber: 1, team1Score: 11, team2Score: 7 }],
  currentSet: 1,
  confirmDeadline: null,
  callDeadline: null,
  callAttempt: 0,
  currentSequence: 2,
  servingTeam: 1,
  players: [
    {
      id: "p1",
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
        displayName: "Ayu",
        avatarUrl: null,
        singlesRating: 1200,
        doublesRating: 1200,
      },
    },
    {
      id: "p2",
      matchId: "m1",
      userId: null,
      participantId: "pt2",
      team: 2,
      ratingBefore: 1200,
      ratingAfter: null,
      ratingDelta: null,
      lockedInAt: null,
      user: null,
    },
  ],
};

describe("matchScoreboard helpers", () => {
  it("resolves team display names with guest fallback", () => {
    expect(teamDisplayName(baseMatch, 1)).toBe("Ayu");
    expect(teamDisplayName(baseMatch, 2)).toBe("Guest");
    expect(teamDisplayName(undefined, 1)).toBe("Team 1");
  });

  it("returns the active set score or a zeroed default", () => {
    expect(activeSetScore(baseMatch)).toEqual({ setNumber: 1, team1Score: 11, team2Score: 7 });
    expect(activeSetScore(undefined)).toEqual({ setNumber: 1, team1Score: 0, team2Score: 0 });
  });

  it("flags confirmation counts under 10 seconds as urgent", () => {
    expect(isConfirmUrgent(11)).toBe(false);
    expect(isConfirmUrgent(10)).toBe(false);
    expect(isConfirmUrgent(9)).toBe(true);
    expect(isConfirmUrgent(0)).toBe(true);
  });
});
