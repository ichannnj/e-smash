import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ClubMemberStatus, ParticipantQueueStatus, RoomVisibility } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { requireRoomUser } from "../rooms/room-snapshot.helper";

@Injectable()
export class SessionLeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSessionLeaderboard(roomId: string, supabaseAuthId: string, limit = 20) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, visibility: true, clubId: true },
    });
    if (!room) {
      throw new NotFoundException("Room not found");
    }

    if (room.visibility === RoomVisibility.PRIVATE) {
      const user = await requireRoomUser(this.prisma, supabaseAuthId);
      const participant = await this.prisma.roomParticipant.findUnique({
        where: { roomId_userId: { roomId, userId: user.id } },
        select: { id: true, queueStatus: true },
      });
      const isActiveParticipant =
        !!participant && participant.queueStatus !== ParticipantQueueStatus.LEFT;
      let hasClubAccess = false;
      if (!isActiveParticipant && room.clubId) {
        const member = await this.prisma.clubMember.findUnique({
          where: { clubId_userId: { clubId: room.clubId, userId: user.id } },
          select: { status: true },
        });
        hasClubAccess = member?.status === ClubMemberStatus.ACTIVE;
      }
      if (!isActiveParticipant && !hasClubAccess) {
        throw new ForbiddenException("Private room access denied");
      }
    }

    const participants = await this.prisma.roomParticipant.findMany({
      where: { roomId },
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
    });

    const sorted = [...participants].sort((a, b) => {
      if (b.sessionWins !== a.sessionWins) return b.sessionWins - a.sessionWins;
      if (a.sessionLosses !== b.sessionLosses) return a.sessionLosses - b.sessionLosses;
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      return a.joinedAt.getTime() - b.joinedAt.getTime();
    });

    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;

    return sorted.slice(0, safeLimit).map((p, index) => ({
      rank: index + 1,
      participantId: p.id,
      userId: p.userId,
      guestName: p.guestName,
      displayName: p.user?.displayName ?? p.guestName ?? "Guest",
      isGuest: p.userId === null,
      wins: p.sessionWins,
      losses: p.sessionLosses,
      gamesPlayed: p.gamesPlayed,
      winRate: p.gamesPlayed > 0 ? p.sessionWins / p.gamesPlayed : 0,
      effectiveRating: p.effectiveRating,
      queueStatus: p.queueStatus,
      user: p.user ?? null,
    }));
  }
}
