import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type MatchType } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";
import { computeTeamEloDeltas } from "./rating";

export interface CompletedMatchPlayerInput {
  id: string;
  participantId: string;
  userId: string | null;
  team: number;
  ratingBefore: number;
}

export interface CompletedMatchInput {
  id: string;
  roomId: string;
  matchType: MatchType;
  winningTeam: number | null;
  players: CompletedMatchPlayerInput[];
  clubId?: string | null;
  isRanked?: boolean;
}

function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  sessionLeaderboardKey(roomId: string): string {
    return `leaderboard:session:${roomId}`;
  }

  weeklyLeaderboardKey(date = new Date()): string {
    return `leaderboard:weekly:${getIsoWeekKey(date)}`;
  }

  async recordCompletedMatch(
    tx: Prisma.TransactionClient,
    match: CompletedMatchInput,
  ): Promise<void> {
    if (match.winningTeam !== 1 && match.winningTeam !== 2) {
      return;
    }

    const team1 = match.players.filter((p) => p.team === 1);
    const team2 = match.players.filter((p) => p.team === 2);
    const now = new Date();

    if (match.clubId) {
      await this.recordClubTrack(tx, match, team1, team2, now);
    }
    if (match.isRanked) {
      await this.recordGlobalTrack(tx, match, team1, team2, now);
    } else if (!match.clubId) {
      for (const p of match.players) {
        await tx.matchPlayer.update({
          where: { id: p.id },
          data: { ratingAfter: p.ratingBefore, ratingDelta: 0 },
        });
      }
    }
  }

  private async recordClubTrack(
    tx: Prisma.TransactionClient,
    match: CompletedMatchInput,
    team1: CompletedMatchPlayerInput[],
    team2: CompletedMatchPlayerInput[],
    now: Date,
  ): Promise<void> {
    const userIds = [
      ...new Set(match.players.map((p) => p.userId).filter((id): id is string => id !== null)),
    ];
    const members =
      userIds.length > 0
        ? await tx.clubMember.findMany({
            where: { clubId: match.clubId!, userId: { in: userIds } },
          })
        : [];
    const memberByUserId = new Map(members.map((m) => [m.userId, m]));
    const field = match.matchType === "SINGLES" ? "clubSinglesRating" : "clubDoublesRating";
    const ratingOf = (p: CompletedMatchPlayerInput) =>
      (p.userId ? memberByUserId.get(p.userId)?.[field] : undefined) ?? p.ratingBefore;

    const { team1Delta, team2Delta } = computeTeamEloDeltas(
      team1.map(ratingOf),
      team2.map(ratingOf),
      match.winningTeam as 1 | 2,
    );

    for (const p of match.players) {
      const member = p.userId ? memberByUserId.get(p.userId) : undefined;
      if (!member) continue;

      const current = member[field];
      const delta = p.team === 1 ? team1Delta : team2Delta;
      const ratingAfter = Math.max(100, current + delta);
      const isWinner = p.team === match.winningTeam;

      await tx.clubMember.update({
        where: { id: member.id },
        data: {
          gamesPlayed: { increment: 1 },
          ...(isWinner ? { wins: { increment: 1 } } : { losses: { increment: 1 } }),
          [field]: ratingAfter,
        },
      });
      await tx.roomParticipant.update({
        where: { id: p.participantId },
        data: { effectiveRating: ratingAfter },
      });
      await tx.matchPlayer.update({
        where: { id: p.id },
        data: { ratingAfter, ratingDelta: ratingAfter - current },
      });
    }

    await this.upsertHeadToHead(tx, match, team1, team2, match.clubId!, now);
  }

  private async recordGlobalTrack(
    tx: Prisma.TransactionClient,
    match: CompletedMatchInput,
    team1: CompletedMatchPlayerInput[],
    team2: CompletedMatchPlayerInput[],
    now: Date,
  ): Promise<void> {
    const userIds = [
      ...new Set(match.players.map((p) => p.userId).filter((id): id is string => id !== null)),
    ];
    const users =
      userIds.length > 0
        ? await tx.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, singlesRating: true, doublesRating: true },
          })
        : [];
    const userById = new Map(users.map((u) => [u.id, u]));
    const field = match.matchType === "SINGLES" ? "singlesRating" : "doublesRating";
    const ratingOf = (p: CompletedMatchPlayerInput) =>
      (p.userId ? userById.get(p.userId)?.[field] : undefined) ?? p.ratingBefore;

    const { team1Delta, team2Delta } = computeTeamEloDeltas(
      team1.map(ratingOf),
      team2.map(ratingOf),
      match.winningTeam as 1 | 2,
    );

    for (const p of match.players) {
      const user = p.userId ? userById.get(p.userId) : undefined;
      if (!user) continue;

      const current = user[field];
      const delta = p.team === 1 ? team1Delta : team2Delta;
      const ratingAfter = Math.max(100, current + delta);

      await tx.user.update({
        where: { id: user.id },
        data: { [field]: ratingAfter },
      });
      if (!match.clubId) {
        await tx.matchPlayer.update({
          where: { id: p.id },
          data: { ratingAfter, ratingDelta: ratingAfter - current },
        });
      }
    }

    await this.upsertHeadToHead(tx, match, team1, team2, null, now);
  }

  private async upsertHeadToHead(
    tx: Prisma.TransactionClient,
    match: CompletedMatchInput,
    team1: CompletedMatchPlayerInput[],
    team2: CompletedMatchPlayerInput[],
    clubId: string | null,
    now: Date,
  ): Promise<void> {
    for (const p1 of team1) {
      if (!p1.userId) continue;
      for (const p2 of team2) {
        if (!p2.userId) continue;

        const [playerAId, playerBId] =
          p1.userId < p2.userId ? [p1.userId, p2.userId] : [p2.userId, p1.userId];
        const p1Won = match.winningTeam === 1;
        const aWon = p1.userId === playerAId ? p1Won : !p1Won;
        const aDelta = aWon ? 1 : 0;
        const bDelta = aWon ? 0 : 1;

        if (clubId) {
          await tx.$executeRaw`
            INSERT INTO "HeadToHead" (
              "id", "playerAId", "playerBId", "matchType", "clubId",
              "playerAWins", "playerBWins", "lastMatchId", "lastPlayedAt"
            )
            VALUES (
              ${randomUUID()}, ${playerAId}, ${playerBId},
              CAST(${match.matchType} AS "MatchType"), ${clubId},
              ${aDelta}, ${bDelta}, ${match.id}, ${now}
            )
            ON CONFLICT ("playerAId", "playerBId", "matchType", "clubId") WHERE "clubId" IS NOT NULL
            DO UPDATE SET
              "playerAWins" = "HeadToHead"."playerAWins" + ${aDelta},
              "playerBWins" = "HeadToHead"."playerBWins" + ${bDelta},
              "lastMatchId" = ${match.id},
              "lastPlayedAt" = ${now}
          `;
        } else {
          await tx.$executeRaw`
            INSERT INTO "HeadToHead" (
              "id", "playerAId", "playerBId", "matchType", "clubId",
              "playerAWins", "playerBWins", "lastMatchId", "lastPlayedAt"
            )
            VALUES (
              ${randomUUID()}, ${playerAId}, ${playerBId},
              CAST(${match.matchType} AS "MatchType"), NULL,
              ${aDelta}, ${bDelta}, ${match.id}, ${now}
            )
            ON CONFLICT ("playerAId", "playerBId", "matchType") WHERE "clubId" IS NULL
            DO UPDATE SET
              "playerAWins" = "HeadToHead"."playerAWins" + ${aDelta},
              "playerBWins" = "HeadToHead"."playerBWins" + ${bDelta},
              "lastMatchId" = ${match.id},
              "lastPlayedAt" = ${now}
          `;
        }
      }
    }
  }

  async updateLeaderboards(match: CompletedMatchInput): Promise<void> {
    if (match.winningTeam !== 1 && match.winningTeam !== 2) {
      return;
    }

    const winners = match.players.filter((p) => p.team === match.winningTeam && p.userId);
    if (winners.length === 0) {
      return;
    }

    const client = this.redis.getClient();
    const sessionKey = this.sessionLeaderboardKey(match.roomId);
    const weeklyKey = this.weeklyLeaderboardKey();

    const pipeline = client.pipeline();
    for (const w of winners) {
      pipeline.zincrby(sessionKey, 1, w.userId!);
      if (match.isRanked) {
        pipeline.zincrby(weeklyKey, 1, w.userId!);
      }
    }
    await pipeline.exec();
  }

  async getSessionLeaderboard(roomId: string, limit = 20) {
    return this.readLeaderboard(this.sessionLeaderboardKey(roomId), limit);
  }

  async getWeeklyLeaderboard(limit = 20) {
    return this.readLeaderboard(this.weeklyLeaderboardKey(), limit);
  }

  private async readLeaderboard(key: string, limit: number) {
    const raw = await this.redis
      .getClient()
      .zrevrange(key, 0, Math.max(0, limit - 1), "WITHSCORES");

    const entries: Array<{ userId: string; wins: number }> = [];
    for (let i = 0; i < raw.length; i += 2) {
      const userId = raw[i];
      if (!userId) continue;
      entries.push({
        userId,
        wins: Number(raw[i + 1] ?? 0),
      });
    }

    if (entries.length === 0) {
      return [];
    }

    const users = await this.prisma.user.findMany({
      where: { id: { in: entries.map((e) => e.userId) } },
      select: {
        id: true,
        username: true,
        displayName: true,
        singlesRating: true,
        doublesRating: true,
      },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    return entries.map((e, idx) => ({
      rank: idx + 1,
      userId: e.userId,
      wins: e.wins,
      user: userMap.get(e.userId) ?? null,
    }));
  }

  async getHeadToHead(supabaseAuthId: string) {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const rows = await this.prisma.headToHead.findMany({
      where: {
        clubId: null,
        OR: [{ playerAId: user.id }, { playerBId: user.id }],
      },
      orderBy: { lastPlayedAt: "desc" },
    });

    const opponentIds = rows.map((r) => (r.playerAId === user.id ? r.playerBId : r.playerAId));
    const opponents =
      opponentIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: opponentIds } },
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              singlesRating: true,
              doublesRating: true,
            },
          })
        : [];
    const opponentMap = new Map(opponents.map((o) => [o.id, o]));

    return rows.map((r) => {
      const isA = r.playerAId === user.id;
      const opponentId = isA ? r.playerBId : r.playerAId;
      return {
        opponentId,
        opponent: opponentMap.get(opponentId) ?? null,
        matchType: r.matchType,
        wins: isA ? r.playerAWins : r.playerBWins,
        losses: isA ? r.playerBWins : r.playerAWins,
        lastMatchId: r.lastMatchId,
        lastPlayedAt: r.lastPlayedAt,
      };
    });
  }
}
