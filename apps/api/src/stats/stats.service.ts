import { Injectable, NotFoundException } from "@nestjs/common";
import type { MatchType, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";
import { computeTeamEloDeltas } from "./rating";

export interface CompletedMatchPlayerInput {
  id: string;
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
    const { team1Delta, team2Delta } = computeTeamEloDeltas(
      team1.map((p) => p.ratingBefore),
      team2.map((p) => p.ratingBefore),
      match.winningTeam,
    );

    for (const p of match.players) {
      const delta = p.team === 1 ? team1Delta : team2Delta;
      const ratingAfter = Math.max(100, p.ratingBefore + delta);

      await tx.matchPlayer.update({
        where: { id: p.id },
        data: { ratingAfter, ratingDelta: delta },
      });

      if (p.userId) {
        const ratingField = match.matchType === "SINGLES" ? "singlesRating" : "doublesRating";
        await tx.user.update({
          where: { id: p.userId },
          data: { [ratingField]: ratingAfter },
        });
      }
    }

    const now = new Date();
    for (const p1 of team1) {
      if (!p1.userId) continue;
      for (const p2 of team2) {
        if (!p2.userId) continue;

        const [playerAId, playerBId] =
          p1.userId < p2.userId ? [p1.userId, p2.userId] : [p2.userId, p1.userId];
        const p1Won = match.winningTeam === 1;
        const aWon = p1.userId === playerAId ? p1Won : !p1Won;

        await tx.headToHead.upsert({
          where: {
            playerAId_playerBId_matchType: {
              playerAId,
              playerBId,
              matchType: match.matchType,
            },
          },
          create: {
            playerAId,
            playerBId,
            matchType: match.matchType,
            playerAWins: aWon ? 1 : 0,
            playerBWins: aWon ? 0 : 1,
            lastMatchId: match.id,
            lastPlayedAt: now,
          },
          update: {
            playerAWins: { increment: aWon ? 1 : 0 },
            playerBWins: { increment: aWon ? 0 : 1 },
            lastMatchId: match.id,
            lastPlayedAt: now,
          },
        });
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
      pipeline.zincrby(weeklyKey, 1, w.userId!);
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
