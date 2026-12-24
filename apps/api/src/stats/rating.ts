export interface EloResult {
  team1Delta: number;
  team2Delta: number;
}

export function computeTeamEloDeltas(
  team1Ratings: number[],
  team2Ratings: number[],
  winningTeam: 1 | 2,
  kFactor = 32,
): EloResult {
  const avg1 = team1Ratings.reduce((sum, r) => sum + r, 0) / Math.max(1, team1Ratings.length);
  const avg2 = team2Ratings.reduce((sum, r) => sum + r, 0) / Math.max(1, team2Ratings.length);

  const expected1 = 1 / (1 + Math.pow(10, (avg2 - avg1) / 400));
  const actual1 = winningTeam === 1 ? 1 : 0;
  const team1Delta = Math.round(kFactor * (actual1 - expected1));

  return {
    team1Delta,
    team2Delta: -team1Delta,
  };
}
