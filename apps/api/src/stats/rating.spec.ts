import { computeTeamEloDeltas } from "./rating";

describe("computeTeamEloDeltas", () => {
  it("gives +16 / -16 for equal-rated teams", () => {
    const res = computeTeamEloDeltas([1200, 1200], [1200, 1200], 1);
    expect(res).toEqual({ team1Delta: 16, team2Delta: -16 });
  });

  it("gives larger delta for upset wins", () => {
    const upset = computeTeamEloDeltas([1000], [1400], 1);
    expect(upset.team1Delta).toBeGreaterThan(25);
    expect(upset.team2Delta).toBe(-upset.team1Delta);
  });
});
