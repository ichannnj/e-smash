import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { MatchStatus, ParticipantQueueStatus, RoomVisibility } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

const PLAYER_USER_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
  singlesRating: true,
  doublesRating: true,
} as const;

export async function requireRoomUser(prisma: PrismaService, supabaseAuthId: string) {
  const user = await prisma.user.findUnique({ where: { supabaseAuthId } });
  if (!user) {
    throw new NotFoundException("User not found");
  }
  return user;
}

export async function requireRoomParticipant(
  prisma: PrismaService,
  roomId: string,
  supabaseAuthId: string,
) {
  const user = await requireRoomUser(prisma, supabaseAuthId);
  const participant = await prisma.roomParticipant.findUnique({
    where: { roomId_userId: { roomId, userId: user.id } },
  });
  if (!participant || participant.queueStatus === ParticipantQueueStatus.LEFT) {
    throw new ForbiddenException("Active room participation is required");
  }
  return participant;
}

export async function fetchRoomSnapshot(
  prisma: PrismaService,
  roomId: string,
  requesterSupabaseAuthId?: string,
) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      courts: {
        orderBy: { sortOrder: "asc" },
        include: {
          currentMatch: {
            include: {
              players: { include: { user: { select: PLAYER_USER_SELECT } } },
            },
          },
        },
      },
      participants: {
        orderBy: { queuedSince: "asc" },
        include: {
          user: { select: PLAYER_USER_SELECT },
        },
      },
      matches: {
        where: {
          OR: [
            {
              status: {
                in: [
                  MatchStatus.UP_NEXT,
                  MatchStatus.COURT_CALL,
                  MatchStatus.LIVE,
                  MatchStatus.PENDING_CONFIRM,
                ],
              },
            },
            {
              status: MatchStatus.COMPLETED,
              completedAt: { gte: new Date(Date.now() - 15 * 60_000) },
            },
          ],
        },
        orderBy: { createdAt: "asc" },
        include: {
          players: { include: { user: { select: PLAYER_USER_SELECT } } },
        },
      },
    },
  });
  if (!room) {
    throw new NotFoundException("Room not found");
  }
  if (requesterSupabaseAuthId && room.visibility === RoomVisibility.PRIVATE) {
    const user = await requireRoomUser(prisma, requesterSupabaseAuthId);
    const isParticipant = room.participants.some(
      (p) => p.userId === user.id && p.queueStatus !== ParticipantQueueStatus.LEFT,
    );
    if (!isParticipant) {
      throw new ForbiddenException("Private room access denied");
    }
  }
  return {
    ...room,
    participants: room.participants.map((p) => {
      const { guestClaimCode: _guestClaimCode, ...safeParticipant } = p;
      return safeParticipant;
    }),
  };
}
