import { MinHeap } from "./min-heap";

export interface CandidatePlayer {
  userId: string;
  rating: number;
  queuedSinceMs: number;
  gamesPlayed: number;
}

export interface RecentMatchHistory {
  partnerCounts: Map<string, number>;
  opponentCounts: Map<string, number>;
}

export interface MatchAssignment {
  team1: CandidatePlayer[];
  team2: CandidatePlayer[];
  cost: number;
}

const WEIGHTS = {
  teamSkillDiff: 1.0,
  internalSkillGap: 0.4,
  repeatPartner: 150,
  repeatOpponent: 60,
  waitTimeBonusPerSec: 0.15,
};

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Selects top-k longest-waiting players using a Min-Heap keyed by queuedSinceMs,
 * tie-broken by fewest gamesPlayed, then userId for determinism.
 */
export function selectCandidates(players: CandidatePlayer[], k: number): CandidatePlayer[] {
  const heap = new MinHeap<CandidatePlayer>((a, b) => {
    if (a.queuedSinceMs !== b.queuedSinceMs) {
      return a.queuedSinceMs - b.queuedSinceMs;
    }
    if (a.gamesPlayed !== b.gamesPlayed) {
      return a.gamesPlayed - b.gamesPlayed;
    }
    return a.userId.localeCompare(b.userId);
  });

  for (const player of players) {
    heap.push(player);
  }
  return heap.extractTopK(k);
}

/**
 * Evaluates all C(N, 4) * 3 valid 2v2 partitions (up to 210 for N=8)
 * and returns the lowest-cost balanced doubles match.
 */
export function findBestDoublesMatch(
  candidates: CandidatePlayer[],
  history: RecentMatchHistory,
  nowMs: number,
): MatchAssignment {
  if (candidates.length < 4) {
    throw new Error("At least 4 candidates are required for a doubles match");
  }

  let best: MatchAssignment | null = null;
  const n = candidates.length;

  for (let i = 0; i < n - 3; i++) {
    for (let j = i + 1; j < n - 2; j++) {
      for (let k = j + 1; k < n - 1; k++) {
        for (let l = k + 1; l < n; l++) {
          const a = candidates[i]!;
          const b = candidates[j]!;
          const c = candidates[k]!;
          const d = candidates[l]!;
          const splits: [[CandidatePlayer, CandidatePlayer], [CandidatePlayer, CandidatePlayer]][] =
            [
              [
                [a, b],
                [c, d],
              ],
              [
                [a, c],
                [b, d],
              ],
              [
                [a, d],
                [b, c],
              ],
            ];

          for (const [team1, team2] of splits) {
            const cost = scoreDoublesPartition(team1, team2, history, nowMs);
            if (!best || cost < best.cost) {
              best = { team1, team2, cost };
            }
          }
        }
      }
    }
  }

  return best!;
}

/**
 * Evaluates all C(N, 2) 1v1 pairs and returns the lowest-cost singles match.
 */
export function findBestSinglesMatch(
  candidates: CandidatePlayer[],
  history: RecentMatchHistory,
  nowMs: number,
): MatchAssignment {
  if (candidates.length < 2) {
    throw new Error("At least 2 candidates are required for a singles match");
  }

  let best: MatchAssignment | null = null;
  const n = candidates.length;

  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const p1 = candidates[i]!;
      const p2 = candidates[j]!;
      const skillDiff = Math.abs(p1.rating - p2.rating);
      const repeatOpp = history.opponentCounts.get(pairKey(p1.userId, p2.userId)) ?? 0;
      const waitBonus =
        ((nowMs - p1.queuedSinceMs) / 1000 + (nowMs - p2.queuedSinceMs) / 1000) *
        WEIGHTS.waitTimeBonusPerSec;

      const cost =
        WEIGHTS.teamSkillDiff * skillDiff + WEIGHTS.repeatOpponent * repeatOpp - waitBonus;

      if (!best || cost < best.cost) {
        best = { team1: [p1], team2: [p2], cost };
      }
    }
  }

  return best!;
}

function scoreDoublesPartition(
  team1: [CandidatePlayer, CandidatePlayer],
  team2: [CandidatePlayer, CandidatePlayer],
  history: RecentMatchHistory,
  nowMs: number,
): number {
  const avg1 = (team1[0].rating + team1[1].rating) / 2;
  const avg2 = (team2[0].rating + team2[1].rating) / 2;
  const teamSkillDiff = Math.abs(avg1 - avg2);

  const internalGap = Math.max(
    Math.abs(team1[0].rating - team1[1].rating),
    Math.abs(team2[0].rating - team2[1].rating),
  );

  const repeatPartner =
    (history.partnerCounts.get(pairKey(team1[0].userId, team1[1].userId)) ?? 0) +
    (history.partnerCounts.get(pairKey(team2[0].userId, team2[1].userId)) ?? 0);

  let repeatOpponent = 0;
  for (const a of team1) {
    for (const b of team2) {
      repeatOpponent += history.opponentCounts.get(pairKey(a.userId, b.userId)) ?? 0;
    }
  }

  const totalWaitSec = [...team1, ...team2].reduce(
    (sum, p) => sum + Math.max(0, (nowMs - p.queuedSinceMs) / 1000),
    0,
  );

  return (
    WEIGHTS.teamSkillDiff * teamSkillDiff +
    WEIGHTS.internalSkillGap * internalGap +
    WEIGHTS.repeatPartner * repeatPartner +
    WEIGHTS.repeatOpponent * repeatOpponent -
    WEIGHTS.waitTimeBonusPerSec * totalWaitSec
  );
}
