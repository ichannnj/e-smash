import { Prisma, type MatchType } from "@prisma/client";
import { randomUUID } from "crypto";

export interface H2HPlayerRef {
  userId: string | null;
}

export interface H2HPairInput {
  matchId: string;
  matchType: MatchType;
  winningTeam: number | null;
  team1: H2HPlayerRef[];
  team2: H2HPlayerRef[];
  clubId: string | null;
  now: Date;
  onlyInvolvingUserId?: string;
}

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** Upserts canonical HeadToHead rows for every cross-team player pair. */
export async function upsertHeadToHeadPairs(
  tx: Prisma.TransactionClient,
  input: H2HPairInput,
): Promise<number> {
  if (input.winningTeam !== 1 && input.winningTeam !== 2) {
    return 0;
  }

  let upserted = 0;
  for (const p1 of input.team1) {
    if (!p1.userId) continue;
    for (const p2 of input.team2) {
      if (!p2.userId) continue;
      if (
        input.onlyInvolvingUserId &&
        p1.userId !== input.onlyInvolvingUserId &&
        p2.userId !== input.onlyInvolvingUserId
      ) {
        continue;
      }

      const [playerAId, playerBId] =
        p1.userId < p2.userId ? [p1.userId, p2.userId] : [p2.userId, p1.userId];
      const p1Won = input.winningTeam === 1;
      const aWon = p1.userId === playerAId ? p1Won : !p1Won;
      const aDelta = aWon ? 1 : 0;
      const bDelta = aWon ? 0 : 1;

      if (input.clubId) {
        await tx.$executeRaw`
          INSERT INTO "HeadToHead" (
            "id", "playerAId", "playerBId", "matchType", "clubId",
            "playerAWins", "playerBWins", "lastMatchId", "lastPlayedAt"
          )
          VALUES (
            ${randomUUID()}, ${playerAId}, ${playerBId},
            CAST(${input.matchType} AS "MatchType"), ${input.clubId},
            ${aDelta}, ${bDelta}, ${input.matchId}, ${input.now}
          )
          ON CONFLICT ("playerAId", "playerBId", "matchType", "clubId") WHERE "clubId" IS NOT NULL
          DO UPDATE SET
            "playerAWins" = "HeadToHead"."playerAWins" + ${aDelta},
            "playerBWins" = "HeadToHead"."playerBWins" + ${bDelta},
            "lastMatchId" = ${input.matchId},
            "lastPlayedAt" = ${input.now}
        `;
      } else {
        await tx.$executeRaw`
          INSERT INTO "HeadToHead" (
            "id", "playerAId", "playerBId", "matchType", "clubId",
            "playerAWins", "playerBWins", "lastMatchId", "lastPlayedAt"
          )
          VALUES (
            ${randomUUID()}, ${playerAId}, ${playerBId},
            CAST(${input.matchType} AS "MatchType"), NULL,
            ${aDelta}, ${bDelta}, ${input.matchId}, ${input.now}
          )
          ON CONFLICT ("playerAId", "playerBId", "matchType") WHERE "clubId" IS NULL
          DO UPDATE SET
            "playerAWins" = "HeadToHead"."playerAWins" + ${aDelta},
            "playerBWins" = "HeadToHead"."playerBWins" + ${bDelta},
            "lastMatchId" = ${input.matchId},
            "lastPlayedAt" = ${input.now}
        `;
      }
      upserted += 1;
    }
  }
  return upserted;
}
