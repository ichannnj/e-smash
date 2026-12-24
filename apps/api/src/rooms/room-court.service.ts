import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchStatus, ParticipantQueueStatus, ParticipantRole, RoomStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "./rooms.gateway";
import { fetchRoomSnapshot, requireRoomParticipant } from "./room-snapshot.helper";

export interface AddCourtInput {
  label?: string;
}

/** Handles court creation and launching UP_NEXT matches onto courts. */
@Injectable()
export class RoomCourtService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
  ) {}

  async launchMatchOnCourt(
    roomId: string,
    courtId: string,
    requesterUserId: string,
    matchId: string,
  ) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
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

    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async addCourt(roomId: string, requesterUserId: string, input: AddCourtInput) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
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

    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }
}
