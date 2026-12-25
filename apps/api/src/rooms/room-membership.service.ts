import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ClubMemberStatus,
  MatchStatus,
  MatchType,
  ParticipantQueueStatus,
  ParticipantRole,
  RoomStatus,
  RoomVisibility,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "./rooms.gateway";
import { fetchRoomSnapshot, requireRoomParticipant, requireRoomUser } from "./room-snapshot.helper";

export interface JoinRoomInput {
  joinCode: string;
}

/** Handles room joining, rejoining, leaving, and QM role delegation. */
@Injectable()
export class RoomMembershipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
  ) {}

  async joinRoom(supabaseAuthId: string, input: JoinRoomInput) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const normalizedCode = input.joinCode.trim().toUpperCase();
    const room = await this.prisma.room.findUnique({
      where: { code: normalizedCode },
    });
    if (!room) {
      throw new NotFoundException("Room not found");
    }
    if (room.status === RoomStatus.ENDED) {
      throw new BadRequestException("Room has ended");
    }

    let clubRatings: { clubSinglesRating: number; clubDoublesRating: number } | null = null;
    if (room.clubId) {
      const club = await this.prisma.club.findUnique({
        where: { id: room.clubId },
        select: { visibility: true },
      });
      const member = await this.prisma.clubMember.findUnique({
        where: { clubId_userId: { clubId: room.clubId, userId: user.id } },
      });
      if (club?.visibility === RoomVisibility.PRIVATE) {
        if (!member || member.status !== ClubMemberStatus.ACTIVE) {
          throw new ForbiddenException("This room belongs to a private club");
        }
      }
      if (room.visibility === RoomVisibility.PRIVATE) {
        if (!member || member.status !== ClubMemberStatus.ACTIVE) {
          throw new ForbiddenException("This private club room requires active club membership");
        }
      }
      if (member?.status === ClubMemberStatus.ACTIVE) {
        clubRatings = member;
      }
    }

    const existing = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: user.id } },
    });

    if (!existing) {
      const effectiveRating = clubRatings
        ? room.preferredType === MatchType.SINGLES
          ? clubRatings.clubSinglesRating
          : clubRatings.clubDoublesRating
        : room.preferredType === MatchType.SINGLES
          ? user.singlesRating
          : user.doublesRating;

      await this.prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId: user.id,
          role: ParticipantRole.PLAYER,
          effectiveRating,
        },
      });
    } else if (existing.queueStatus === ParticipantQueueStatus.LEFT) {
      await this.prisma.roomParticipant.update({
        where: { id: existing.id },
        data: {
          queueStatus: ParticipantQueueStatus.WAITING,
          queuedSince: new Date(),
        },
      });
    }

    const snapshot = await fetchRoomSnapshot(this.prisma, room.id);
    this.gateway.emitRoomSnapshot(room.id, snapshot);
    return snapshot;
  }

  async delegateRole(
    roomId: string,
    requesterUserId: string,
    targetParticipantId: string,
    role: ParticipantRole,
  ) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM) {
      throw new ForbiddenException("Only HOST_QM can delegate roles");
    }
    if (role === ParticipantRole.HOST_QM) {
      throw new BadRequestException("Cannot assign HOST_QM via delegation");
    }

    const target = await this.prisma.roomParticipant.findUnique({
      where: { id: targetParticipantId },
    });
    if (!target || target.roomId !== roomId) {
      throw new NotFoundException("Participant not found in room");
    }
    if (target.role === ParticipantRole.HOST_QM) {
      throw new BadRequestException("Cannot demote HOST_QM");
    }

    await this.prisma.roomParticipant.update({
      where: { id: targetParticipantId },
      data: { role },
    });

    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async leaveRoom(roomId: string, supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException("Room not found");
    }
    if (room.status === RoomStatus.ENDED) {
      throw new BadRequestException("Room has ended");
    }

    if (room.clubId) {
      const club = await this.prisma.club.findUnique({
        where: { id: room.clubId },
        select: { visibility: true },
      });
      if (club?.visibility === RoomVisibility.PRIVATE) {
        const member = await this.prisma.clubMember.findUnique({
          where: { clubId_userId: { clubId: room.clubId, userId: user.id } },
        });
        if (!member || member.status !== ClubMemberStatus.ACTIVE) {
          throw new ForbiddenException("This room belongs to a private club");
        }
      }
    }

    const participant = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId: user.id } },
    });
    if (!participant) {
      throw new NotFoundException("Not a participant in this room");
    }
    if (participant.queueStatus === ParticipantQueueStatus.LEFT) {
      return fetchRoomSnapshot(this.prisma, roomId);
    }
    if (participant.queueStatus === ParticipantQueueStatus.PLAYING) {
      throw new BadRequestException(
        "Cannot leave while playing in a LIVE or PENDING_CONFIRM match until it completes or is cancelled by a Queuemaster",
      );
    }
    if (participant.role === ParticipantRole.HOST_QM) {
      const activeCoQm = await this.prisma.roomParticipant.findFirst({
        where: {
          roomId,
          role: ParticipantRole.CO_QM,
          queueStatus: { not: ParticipantQueueStatus.LEFT },
          id: { not: participant.id },
        },
      });
      if (!activeCoQm) {
        throw new BadRequestException(
          "HOST_QM cannot leave without an active CO_QM. Delegate a CO_QM or end the room first.",
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (participant.queueStatus === ParticipantQueueStatus.ON_DECK) {
        const upNextMatches = await tx.match.findMany({
          where: {
            roomId,
            status: MatchStatus.UP_NEXT,
            players: { some: { userId: user.id } },
          },
          include: { players: true },
        });

        for (const match of upNextMatches) {
          const otherParticipantIds = match.players
            .map((p) => p.participantId)
            .filter((pid) => pid !== participant.id);

          if (otherParticipantIds.length > 0) {
            await tx.roomParticipant.updateMany({
              where: { id: { in: otherParticipantIds } },
              data: { queueStatus: ParticipantQueueStatus.WAITING },
            });
          }

          await tx.match.update({
            where: { id: match.id },
            data: { status: MatchStatus.CANCELLED },
          });
        }
      }

      await tx.roomParticipant.update({
        where: { id: participant.id },
        data: {
          queueStatus: ParticipantQueueStatus.LEFT,
          ...(participant.role === ParticipantRole.CO_QM ? { role: ParticipantRole.PLAYER } : {}),
        },
      });
    });

    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }
}
