import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomInt } from "crypto";
import {
  MatchFormat,
  MatchStatus,
  MatchType,
  ParticipantQueueStatus,
  ParticipantRole,
  RoomStatus,
  RoomVisibility,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "./rooms.gateway";

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface CreateRoomInput {
  name: string;
  courtCount?: number;
  venueName?: string;
  visibility?: RoomVisibility;
  isRanked?: boolean;
  defaultFormat?: MatchFormat;
  preferredType?: MatchType;
  allowMixedModes?: boolean;
}

export interface JoinRoomInput {
  joinCode: string;
}

export interface AddCourtInput {
  label?: string;
}

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
  ) {}

  async listRooms(supabaseAuthId: string) {
    const user = await this.requireUser(supabaseAuthId);
    return this.prisma.room.findMany({
      where: {
        status: { in: [RoomStatus.OPEN, RoomStatus.ACTIVE] },
        OR: [
          { visibility: RoomVisibility.PUBLIC },
          { participants: { some: { userId: user.id } } },
        ],
      },
      include: {
        _count: { select: { courts: true, participants: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
  }

  async createRoom(supabaseAuthId: string, input: CreateRoomInput) {
    const courtCount = input.courtCount ?? 1;
    if (!Number.isInteger(courtCount) || courtCount < 1 || courtCount > 20) {
      throw new BadRequestException("courtCount must be an integer between 1 and 20");
    }

    const user = await this.requireUser(supabaseAuthId);

    const joinCode = await this.generateUniqueJoinCode();
    const courtsData = Array.from({ length: courtCount }, (_, idx) => ({
      label: `Court ${idx + 1}`,
      sortOrder: idx + 1,
    }));

    const preferredType = input.preferredType ?? MatchType.DOUBLES;
    const effectiveRating =
      preferredType === MatchType.SINGLES ? user.singlesRating : user.doublesRating;

    const room = await this.prisma.room.create({
      data: {
        name: input.name.trim(),
        code: joinCode,
        venueName: input.venueName?.trim(),
        visibility: input.visibility ?? RoomVisibility.PUBLIC,
        isRanked: input.isRanked ?? true,
        defaultFormat: input.defaultFormat ?? MatchFormat.SINGLE_SET_21,
        preferredType,
        allowMixedModes: input.allowMixedModes ?? true,
        hostUserId: user.id,
        courts: { create: courtsData },
        participants: {
          create: {
            userId: user.id,
            role: ParticipantRole.HOST_QM,
            effectiveRating,
          },
        },
      },
    });

    return this.getRoomSnapshot(room.id);
  }

  async joinRoom(supabaseAuthId: string, input: JoinRoomInput) {
    const user = await this.requireUser(supabaseAuthId);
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

    const existing = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: user.id } },
    });

    if (!existing) {
      const effectiveRating =
        room.preferredType === MatchType.SINGLES ? user.singlesRating : user.doublesRating;

      await this.prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId: user.id,
          role: ParticipantRole.PLAYER,
          effectiveRating,
        },
      });
    }

    const snapshot = await this.getRoomSnapshot(room.id);
    this.gateway.emitRoomSnapshot(room.id, snapshot);
    return snapshot;
  }

  async getRoomSnapshot(roomId: string, requesterSupabaseAuthId?: string) {
    const playerUserSelect = {
      id: true,
      displayName: true,
      avatarUrl: true,
      singlesRating: true,
      doublesRating: true,
    } as const;

    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        courts: {
          orderBy: { sortOrder: "asc" },
          include: {
            currentMatch: {
              include: {
                players: { include: { user: { select: playerUserSelect } } },
              },
            },
          },
        },
        participants: {
          orderBy: { queuedSince: "asc" },
          include: {
            user: { select: playerUserSelect },
          },
        },
        matches: {
          where: {
            status: { in: [MatchStatus.UP_NEXT, MatchStatus.LIVE, MatchStatus.PENDING_CONFIRM] },
          },
          orderBy: { createdAt: "asc" },
          include: {
            players: { include: { user: { select: playerUserSelect } } },
          },
        },
      },
    });
    if (!room) {
      throw new NotFoundException("Room not found");
    }
    if (requesterSupabaseAuthId && room.visibility === RoomVisibility.PRIVATE) {
      const user = await this.requireUser(requesterSupabaseAuthId);
      const isParticipant = room.participants.some((p) => p.userId === user.id);
      if (!isParticipant) {
        throw new ForbiddenException("Private room access denied");
      }
    }
    return room;
  }

  async launchMatchOnCourt(
    roomId: string,
    courtId: string,
    requesterUserId: string,
    matchId: string,
  ) {
    const requester = await this.requireParticipant(roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM && requester.role !== ParticipantRole.CO_QM) {
      throw new ForbiddenException("Only HOST_QM or CO_QM can launch matches");
    }

    await this.prisma.$transaction(async (tx) => {
      const court = await tx.court.findFirst({ where: { id: courtId, roomId } });
      if (!court) throw new NotFoundException("Court not found in room");
      if (court.currentMatchId) {
        throw new BadRequestException("Court already has an active match");
      }

      const match = await tx.match.findFirst({
        where: { id: matchId, roomId, status: MatchStatus.UP_NEXT },
        include: { players: true },
      });
      if (!match) throw new NotFoundException("UP_NEXT match not found");

      await tx.match.update({
        where: { id: matchId },
        data: { courtId, status: MatchStatus.LIVE, startedAt: new Date() },
      });
      await tx.court.update({
        where: { id: courtId },
        data: { currentMatchId: matchId },
      });

      await tx.room.updateMany({
        where: { id: roomId, status: RoomStatus.OPEN },
        data: { status: RoomStatus.ACTIVE },
      });

      const participantIds = match.players.map((p) => p.participantId);
      if (participantIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: { id: { in: participantIds } },
          data: { queueStatus: ParticipantQueueStatus.PLAYING },
        });
      }
    });

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async addCourt(roomId: string, requesterUserId: string, input: AddCourtInput) {
    const requester = await this.requireParticipant(roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM && requester.role !== ParticipantRole.CO_QM) {
      throw new ForbiddenException("Only HOST_QM or CO_QM can add courts");
    }

    const count = await this.prisma.court.count({ where: { roomId } });
    const sortOrder = count + 1;
    await this.prisma.court.create({
      data: {
        roomId,
        sortOrder,
        label: input.label?.trim() || `Court ${sortOrder}`,
      },
    });

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async delegateRole(
    roomId: string,
    requesterUserId: string,
    targetParticipantId: string,
    role: ParticipantRole,
  ) {
    const requester = await this.requireParticipant(roomId, requesterUserId);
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

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async endRoom(roomId: string, requesterUserId: string) {
    const requester = await this.requireParticipant(roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM) {
      throw new ForbiddenException("Only HOST_QM can end the room");
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { status: RoomStatus.ENDED, endedAt: new Date() },
    });

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  private async requireUser(supabaseAuthId: string) {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  private async requireParticipant(roomId: string, supabaseAuthId: string) {
    const user = await this.requireUser(supabaseAuthId);
    const participant = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId: user.id } },
    });
    if (!participant) {
      throw new ForbiddenException("Not a participant of this room");
    }
    return participant;
  }

  private async generateUniqueJoinCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
      }
      const existing = await this.prisma.room.findUnique({
        where: { code },
      });
      if (!existing) {
        return code;
      }
    }
    throw new Error("Failed to generate unique join code");
  }
}
