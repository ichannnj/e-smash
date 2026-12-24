import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ClubMemberStatus, RoomVisibility } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { requireRoomUser } from "../rooms/room-snapshot.helper";

@Injectable()
export class ClubStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getLeaderboard(clubId: string, supabaseAuthId: string) {
    await this.requireClubAccess(clubId, supabaseAuthId);

    const members = await this.prisma.clubMember.findMany({
      where: { clubId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            singlesRating: true,
            doublesRating: true,
          },
        },
      },
      orderBy: [{ wins: "desc" }, { gamesPlayed: "desc" }, { losses: "asc" }],
    });

    return members.map((member, index) => ({
      rank: index + 1,
      clubMemberId: member.id,
      clubId: member.clubId,
      userId: member.userId,
      role: member.role,
      status: member.status,
      gamesPlayed: member.gamesPlayed,
      wins: member.wins,
      losses: member.losses,
      clubSinglesRating: member.clubSinglesRating,
      clubDoublesRating: member.clubDoublesRating,
      user: member.user,
    }));
  }

  async getHeadToHead(clubId: string, supabaseAuthId: string) {
    const user = await this.requireClubAccess(clubId, supabaseAuthId);

    const rows = await this.prisma.headToHead.findMany({
      where: {
        clubId,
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
        clubId: r.clubId,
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

  private async requireClubAccess(clubId: string, supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      select: { visibility: true },
    });
    if (!club) {
      throw new NotFoundException("Club not found");
    }
    if (club.visibility === RoomVisibility.PRIVATE) {
      const member = await this.prisma.clubMember.findUnique({
        where: { clubId_userId: { clubId, userId: user.id } },
        select: { status: true },
      });
      if (!member || member.status !== ClubMemberStatus.ACTIVE) {
        throw new ForbiddenException("This club is private");
      }
    }
    return user;
  }
}
