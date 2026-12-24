import {
  CandidatePlayer,
  RecentMatchHistory,
  findBestDoublesMatch,
  findBestSinglesMatch,
  pairKey,
  selectCandidates,
} from "./matchmaker";

describe("Min-Heap & Bounded Matchmaker", () => {
  const emptyHistory = (): RecentMatchHistory => ({
    partnerCounts: new Map(),
    opponentCounts: new Map(),
  });

  it("selects top-k longest-waiting players and tie-breaks by fewest gamesPlayed", () => {
    const players: CandidatePlayer[] = [
      { userId: "u4", rating: 1500, queuedSinceMs: 2000, gamesPlayed: 2 },
      { userId: "u2", rating: 1500, queuedSinceMs: 1000, gamesPlayed: 3 },
      { userId: "u1", rating: 1500, queuedSinceMs: 1000, gamesPlayed: 1 },
      { userId: "u3", rating: 1500, queuedSinceMs: 1500, gamesPlayed: 0 },
    ];

    const top3 = selectCandidates(players, 3);
    expect(top3.map((p) => p.userId)).toEqual(["u1", "u2", "u3"]);
  });

  it("balances 2v2 teams across 8 candidates (210 partitions) by skill", () => {
    const now = 100_000;
    const candidates: CandidatePlayer[] = [
      { userId: "p1", rating: 1800, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "p2", rating: 1800, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "p3", rating: 1200, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "p4", rating: 1200, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "p5", rating: 1500, queuedSinceMs: 50_000, gamesPlayed: 0 },
      { userId: "p6", rating: 1500, queuedSinceMs: 50_000, gamesPlayed: 0 },
      { userId: "p7", rating: 1500, queuedSinceMs: 50_000, gamesPlayed: 0 },
      { userId: "p8", rating: 1500, queuedSinceMs: 50_000, gamesPlayed: 0 },
    ];

    const match = findBestDoublesMatch(candidates, emptyHistory(), now);
    const avg1 = (match.team1[0]!.rating + match.team1[1]!.rating) / 2;
    const avg2 = (match.team2[0]!.rating + match.team2[1]!.rating) / 2;
    expect(Math.abs(avg1 - avg2)).toBe(0);
  });

  it("penalizes repeat partners in 2v2 selection", () => {
    const now = 100_000;
    const candidates: CandidatePlayer[] = [
      { userId: "a", rating: 1500, queuedSinceMs: 10_000, gamesPlayed: 1 },
      { userId: "b", rating: 1500, queuedSinceMs: 10_000, gamesPlayed: 1 },
      { userId: "c", rating: 1500, queuedSinceMs: 10_000, gamesPlayed: 1 },
      { userId: "d", rating: 1500, queuedSinceMs: 10_000, gamesPlayed: 1 },
    ];

    const history = emptyHistory();
    history.partnerCounts.set(pairKey("a", "b"), 2);

    const match = findBestDoublesMatch(candidates, history, now);
    const team1Ids = match.team1.map((p) => p.userId).sort();
    const team2Ids = match.team2.map((p) => p.userId).sort();
    expect(team1Ids).not.toEqual(["a", "b"]);
    expect(team2Ids).not.toEqual(["a", "b"]);
  });

  it("selects balanced 1v1 singles match", () => {
    const now = 100_000;
    const candidates: CandidatePlayer[] = [
      { userId: "s1", rating: 1200, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "s2", rating: 1510, queuedSinceMs: 10_000, gamesPlayed: 0 },
      { userId: "s3", rating: 1500, queuedSinceMs: 10_000, gamesPlayed: 0 },
    ];

    const match = findBestSinglesMatch(candidates, emptyHistory(), now);
    const ids = [match.team1[0]!.userId, match.team2[0]!.userId].sort();
    expect(ids).toEqual(["s2", "s3"]);
  });
});
